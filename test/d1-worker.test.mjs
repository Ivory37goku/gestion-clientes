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
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          const values = args.map(value => value instanceof ArrayBuffer ? new Uint8Array(value) : value);
          const statement = sqlite.prepare(sql);
          return {
            first: async () => statement.get(...values),
            all: async () => ({ results: statement.all(...values) }),
            run: () => statement.run(...values)
          };
        }
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        statements.forEach(statement => statement.run());
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const user = new Map([['Bearer token-a', 'account-a'], ['Bearer token-b', 'account-b']])
      .get(init.headers.Authorization);
    return user ? Response.json({ id: user }) : new Response(null, { status: 401 });
  });
  const call = (path, token, body) => worker.fetch(new Request('https://worker.example/api/sync/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: token ? { Authorization: 'Bearer ' + token } : undefined,
    body: body instanceof Uint8Array ? body : JSON.stringify(body)
  }), { SYNC_DB: db });

  for (const [path, version] of [['gestion-clientes', 'updated_at'], ['control-laboral', 'revision']]) {
    assert.equal((await call(path)).status, 401);
    const payload = { edits: [path] };
    const write = await call(path, 'token-a', { user_id: 'account-b', payload, previous: null });
    assert.equal(write.status, 200);
    const { data: created } = await write.json();
    assert.deepEqual(await (await call(path, 'token-b')).json(), { data: null });
    assert.deepEqual(await (await call(path, 'token-a')).json(), { data: { ...created, payload } });
    assert.deepEqual(await (await call(path + '?known=' + encodeURIComponent(created[version]), 'token-a')).json(), { unchanged: true });
    assert.equal((await call(path, 'token-a', { payload, previous: null })).status, 409);
    const change = { payload: { edits: ['new'] }, previous: created[version] };
    const updated = await (await call(path, 'token-a', change)).json();
    assert.notEqual(updated.data[version], created[version]);
    assert.equal((await call(path, 'token-a', change)).status, 409);
  }

  const bytes = new Uint8Array(520 * 1024);
  bytes[bytes.length - 1] = 123;
  const filename = createHash('sha256').update(bytes).digest('hex') + '.pdf';
  const attachment = 'attachments?file=' + filename;
  assert.equal((await call(attachment, 'token-a', bytes.slice(0, -1))).status, 400);
  assert.equal((await call(attachment, 'token-a', bytes)).status, 201);
  assert.equal((await call(attachment, 'token-b')).status, 404);
  assert.deepEqual(new Uint8Array(await (await call(attachment, 'token-a')).arrayBuffer()), bytes);
});
