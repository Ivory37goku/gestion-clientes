const test = require('node:test');
const assert = require('node:assert/strict');

test('D1 preserves section structure, empty lists and older payload values', async () => {
  const { sectionParts, joinSections } = await import('../cloudflare/sync.mjs');
  const sections = {
    clientes: [{ id: 'a', name: "D'Ávila" }, { id: 'b' }],
    tareas: [],
    settings: { lang: 'es' },
    enabled: false
  };
  const rows = Object.entries(sections).flatMap(([name, value]) => sectionParts(name, value));
  assert.deepEqual({ ...joinSections(rows) }, sections);
  assert.throws(() => sectionParts('attachments', ['ñ'.repeat(500001)]), RangeError);
});

test('D1 isolates accounts and rejects a stale write without changing their records', async () => {
  const { DatabaseSync } = require('node:sqlite');
  const { createHash } = require('node:crypto');
  const fs = require('node:fs');
  const { serveSync } = await import('../cloudflare/sync.mjs');
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(fs.readFileSync(require.resolve('../cloudflare/migrations/0002_sync_free.sql'), 'utf8'));
  const d1 = {
    prepare(sql) {
      return {
        bind(...args) {
          const statement = sqlite.prepare(sql);
          return {
            first: async () => statement.get(...args),
            execute: () => sql.startsWith('SELECT')
              ? { results: statement.all(...args) } : { meta: statement.run(...args) }
          };
        }
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(statement => statement.execute());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  const alice = 'a'.repeat(43);
  const bob = 'b'.repeat(43);
  for (const [subject, token] of [['alice', alice], ['bob', bob]]) {
    sqlite.prepare('INSERT INTO sync_accounts VALUES (?)').run(subject);
    sqlite.prepare('INSERT INTO sync_devices VALUES (?, ?, ?)').run(
      createHash('sha256').update(token).digest('hex'), subject, Date.now() + 60_000
    );
  }
  function call(token, change, suffix = '', app = 'clientes') {
    const request = new Request('https://worker.example/api/sync/' + app + suffix, {
      method: change ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer d1_' + token },
      body: change && JSON.stringify(change)
    });
    return serveSync(request, d1, app, (body, status) => Response.json(body, { status }));
  }
  assert.equal((await call('invalid')).status, 401);
  assert.deepEqual(await (await call(alice, { revision: 0, sections: { clients: [{ id: 'c1' }] } })).json(), { revision: 1 });
  assert.equal((await call(alice, { revision: 0, sections: { clients: [] } })).status, 409);
  assert.deepEqual(await (await call(alice)).json(), { revision: 1, payload: { clients: [{ id: 'c1' }] } });
  assert.deepEqual(await (await call(alice, null, '?revision=1')).json(), { revision: 1 });
  assert.deepEqual(await (await call(bob)).json(), { revision: 0 });
  assert.deepEqual(await (await call(alice, null, '', 'laboral')).json(), { revision: 0 });
});

test('the offline import retains large UTF-8 records and requires every private document', async t => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const { createHash } = require('node:crypto');
  const { DatabaseSync } = require('node:sqlite');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'd1-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = Buffer.alloc(100_000, 42);
  const subject = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const attachment = subject + '/' + createHash('sha256').update(file).digest('hex') + '.pdf';
  const note = "Versión de Álvaro '☀️'".repeat(9000);
  const exported = [{ app: 'clientes', user_id: subject, payload: { documents: [{ id: 'pdf', attachment: { path: attachment }, note }] } }];
  const local = name => path.join(directory, name);
  fs.writeFileSync(local('data.json'), JSON.stringify(exported));
  fs.writeFileSync(local('a.pdf'), file);
  fs.writeFileSync(local('files.json'), JSON.stringify([{ path: attachment, file: 'a.pdf' }]));
  const args = [require.resolve('../cloudflare/prepare-import.mjs'), local('data.json'), local('data.sql'), local('devices.json')];
  assert.notEqual(spawnSync(process.execPath, args).status, 0);
  assert.equal(fs.existsSync(local('data.sql')), false);
  const prepared = spawnSync(process.execPath, [...args, local('files.json')], { encoding: 'utf8' });
  assert.equal(prepared.status, 0, prepared.stderr);
  const migration = new DatabaseSync(':memory:');
  migration.exec(fs.readFileSync(require.resolve('../cloudflare/migrations/0002_sync_free.sql'), 'utf8'));
  const sql = fs.readFileSync(local('data.sql'), 'utf8');
  assert.ok(sql.split('\n').every(line => Buffer.byteLength(line) < 100_000));
  migration.exec(sql);
  assert.equal(JSON.parse(migration.prepare('SELECT value FROM sync_parts WHERE position = 0').get().value).note, note);
  const restored = migration.prepare('SELECT bytes FROM sync_files ORDER BY position').all();
  assert.deepEqual(Buffer.concat(restored.map(part => Buffer.from(part.bytes))), file);
  assert.equal(fs.statSync(local('devices.json')).mode & 0o777, 0o600);
});
