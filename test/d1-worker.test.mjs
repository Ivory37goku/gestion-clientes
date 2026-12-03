import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import worker from '../cloudflare/worker.mjs';

test('D1 sync isolates authenticated owners and rejects conflicting writes', async t => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(readFileSync(new URL('../cloudflare/sync-migrations/0001_sync.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../cloudflare/sync-migrations/0002_accounts.sql', import.meta.url), 'utf8'));
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          const values = args.map(value => value instanceof ArrayBuffer ? new Uint8Array(value) : value);
          const statement = sqlite.prepare(sql);
          return {
            first: async () => statement.get(...values),
            all: async () => ({ results: statement.all(...values) }),
            run: async () => ({ results: statement.all(...values) })
          };
        }
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  const emails = new Map();
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(init.headers['api-key'], 'test-key');
    const message = JSON.parse(init.body);
    assert.deepEqual(message.sender, { email: 'test@example.com', name: 'IVORY37' });
    emails.set(message.to[0].email, message.textContent.match(/[0-9a-f]{64}$/)[0]);
    return Response.json({ id: 'mock-delivery' });
  });
  const env = { SYNC_DB: db, BREVO_API_KEY: 'test-key', AUTH_FROM_EMAIL: 'test@example.com' };
  const request = (path, token, body) => worker.fetch(new Request('https://worker.example/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: token ? { Authorization: 'Bearer ' + token } : undefined,
    body: body instanceof Uint8Array ? body : JSON.stringify(body)
  }), env);
  const call = (path, token, body) => request('sync/' + path, token, body);
  sqlite.prepare('INSERT INTO sync_legacy_owners(email, user_id) VALUES (?, ?)').run('legacy@example.com', 'legacy-account');
  const password = 'example password only';
  async function register(email) {
    assert.equal((await request('auth/send-code', null, { email })).status, 200);
    const code = emails.get(email);
    assert.equal((await request('auth/verify', null, { email, password, code: '0'.repeat(64) })).status, 401);
    const verified = await request('auth/verify', null, { email, password, code });
    assert.equal(verified.status, 200);
    assert.equal((await request('auth/verify', null, { email, password, code })).status, 401);
    return (await verified.json()).session;
  }
  const legacy = await register('legacy@example.com');
  assert.equal(legacy.user.id, 'legacy-account');
  const other = await register('other@example.com');
  const first = legacy.access_token;
  const second = other.access_token;
  assert.equal((await request('auth/login', null, { email: legacy.user.email, password })).status, 200);

  for (const [path, version] of [['gestion-clientes', 'updated_at'], ['control-laboral', 'revision']]) {
    assert.equal((await call(path)).status, 401);
    const payload = { edits: [path] };
    const write = await call(path, first, { user_id: 'account-b', payload, previous: null });
    assert.equal(write.status, 200);
    const { data: created } = await write.json();
    assert.deepEqual(await (await call(path, second)).json(), { data: null });
    assert.deepEqual(await (await call(path, first)).json(), { data: { ...created, payload } });
    assert.deepEqual(await (await call(path + '?known=' + encodeURIComponent(created[version]), first)).json(), { unchanged: true });
    assert.equal((await call(path, first, { payload, previous: null })).status, 409);
    const change = { payload: { edits: ['new'] }, previous: created[version] };
    const updated = await (await call(path, first, change)).json();
    assert.notEqual(updated.data[version], created[version]);
    assert.equal((await call(path, first, change)).status, 409);
  }

  const bytes = new Uint8Array(520 * 1024);
  bytes[bytes.length - 1] = 123;
  const filename = createHash('sha256').update(bytes).digest('hex') + '.pdf';
  const attachment = 'attachments?file=' + filename;
  assert.equal((await call(attachment, first, bytes.slice(0, -1))).status, 400);
  assert.equal((await call(attachment, first, bytes)).status, 201);
  assert.equal((await call(attachment, second)).status, 404);
  assert.deepEqual(new Uint8Array(await (await call(attachment, first)).arrayBuffer()), bytes);
  sqlite.prepare('DELETE FROM sync_attachments WHERE user_id = ? AND filename = ? AND part = ?')
    .run(legacy.user.id, filename, 1);
  assert.equal((await call(attachment, first)).status, 409);
  assert.equal((await call(attachment, first, bytes)).status, 201);
  assert.deepEqual(new Uint8Array(await (await call(attachment, first)).arrayBuffer()), bytes);
  assert.equal((await request('auth/logout', first, {})).status, 200);
  assert.equal((await call('gestion-clientes', first)).status, 401);
});
