const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('D1 client sends changed sections and keeps the existing account identifier', async () => {
  const values = new Map();
  const writes = [];
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../d1-client.js'), 'utf8'), {
    window, URL, Date, JSON,
    localStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) },
    async fetch(url, request) {
      assert.equal(request.headers.Authorization, 'Bearer d1_' + 't'.repeat(43));
      if (url.pathname === '/api/session') return Response.json({ user: { id: 'existing-id' } });
      assert.equal(url.pathname, '/api/sync/clientes');
      if (request.method === 'POST') {
        writes.push(JSON.parse(request.body));
        return Response.json({ revision: 3 });
      }
      if (url.search) {
        assert.equal(url.searchParams.get('revision'), '2');
        return Response.json({ revision: 2 });
      }
      return Response.json({ revision: 2, payload: { tasks: [{ id: 't' }], documents: [] } });
    }
  });
  const client = window.IvoryD1.createClient('https://worker.example', 'clientes');
  const login = await client.auth.signInWithPassword({ email: 'owner@example.test', password: 'd1_' + 't'.repeat(43) });
  assert.equal(login.data.user.id, 'existing-id');
  const table = () => client.from('gestion_clientes');
  const first = await table().select('payload,updated_at').eq('user_id', 'existing-id').maybeSingle();
  assert.equal(first.data.payload.tasks[0].id, 't');
  const probe = await table().select('updated_at').eq('user_id', 'existing-id').maybeSingle();
  assert.equal(probe.data.updated_at, first.data.updated_at);
  const updated = await table().update({ payload: { tasks: [{ id: 't', status: 'done' }], documents: [] } })
    .eq('user_id', 'existing-id').eq('updated_at', probe.data.updated_at).select('updated_at').maybeSingle();
  assert.equal(updated.data.revision, 3);
  assert.deepEqual(writes, [{ revision: 2, sections: { tasks: [{ id: 't', status: 'done' }] }, remove: [] }]);
  await client.auth.signOut();
  assert.equal(values.size, 0);
});
