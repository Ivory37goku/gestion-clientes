import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const origin = process.env.PREVIEW_URL;
const token = process.env.D1_TEST_TOKEN;
async function request(path, { method = 'GET', body, type, authorized = true } = {}) {
  const headers = {};
  if (authorized) headers.Authorization = 'Bearer ' + token;
  if (type) headers['Content-Type'] = type;
  return fetch(origin + path, { method, headers, body });
}

const session = await request('/api/session');
assert.equal(session.status, 200);
assert.equal((await session.json()).user.id, process.env.D1_TEST_SUBJECT);

for (const app of ['clientes', 'laboral']) {
  const route = '/api/sync/' + app;
  assert.equal((await request(route, { authorized: false })).status, 401);
  assert.deepEqual(await (await request(route)).json(), { revision: 0 });
  const sections = { sample: [{ id: app, status: 'prueba' }] };
  const write = () => request(route, {
    method: 'POST', type: 'application/json', body: JSON.stringify({ revision: 0, sections })
  });
  assert.equal((await write()).status, 200);
  assert.equal((await write()).status, 409);
  assert.deepEqual(await (await request(route)).json(), { revision: 1, payload: sections });
  assert.deepEqual(await (await request(route + '?revision=1')).json(), { revision: 1 });
}

const bytes = Buffer.from('%PDF-1.6 prueba D1');
const name = createHash('sha256').update(bytes).digest('hex') + '.pdf';
const asset = '/api/attachments/' + name;
assert.equal((await request(asset, { method: 'POST', type: 'application/pdf', body: bytes })).status, 201);
assert.equal((await request(asset, { authorized: false })).status, 401);
assert.deepEqual(Buffer.from(await (await request(asset)).arrayBuffer()), bytes);
console.log('Sincronización, revisiones y adjuntos privados verificados en D1 remoto.');
