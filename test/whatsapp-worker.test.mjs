import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import worker from '../cloudflare/worker.mjs';

const migrations = new URL('../cloudflare/sync-migrations/', import.meta.url);
const phone = '34600123456';
const secret = 'app-secret-for-tests';

function setup(t, extra = {}) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  for (const file of readdirSync(migrations).sort()) sqlite.exec(readFileSync(new URL(file, migrations), 'utf8'));
  const db = {
    prepare: sql => ({ bind: (...values) => {
      const statement = sqlite.prepare(sql);
      return {
        first: async () => statement.get(...values) || null,
        all: async () => ({ results: statement.all(...values).map(row => ({ ...row })) }),
        run: async () => ({ results: statement.all(...values) })
      };
    } }),
    batch: async statements => { const out = []; for (const item of statements) out.push(await item.run()); return out; }
  };
  const tokens = {};
  for (const [name, email] of [['owner', 'owner@example.com'], ['other', 'other@example.com']]) {
    tokens[name] = createHash('sha256').update(name).digest('hex');
    sqlite.prepare('INSERT INTO sync_accounts VALUES (?, ?, ?, ?)').run(name, email, 's', 'h');
    sqlite.prepare('INSERT INTO sync_sessions VALUES (?, ?, ?)').run(createHash('sha256').update(tokens[name]).digest('hex'), name, 9999999999);
  }
  const env = {
    SYNC_DB: db, WHATSAPP_PHONE_NUMBER_ID: '111', WHATSAPP_ACCESS_TOKEN: 'access-for-tests', WHATSAPP_APP_SECRET: secret,
    WHATSAPP_VERIFY_TOKEN: 'verify-for-tests', WHATSAPP_OWNER_EMAIL: 'Owner@example.com', ...extra
  };
  const fetchWorker = (path, init) => worker.fetch(new Request('https://worker.example' + path, init), env);
  const hook = (value, options = {}) => {
    const body = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: options.phoneId || '111' }, ...value } }] }] });
    const signature = 'sha256=' + createHmac('sha256', options.secret || secret).update(body).digest('hex');
    return fetchWorker('/api/whatsapp/webhook', { method: 'POST', headers: { 'X-Hub-Signature-256': signature }, body });
  };
  const api = (user, query = '', body) => fetchWorker('/api/sync/whatsapp' + query, {
    method: body ? 'POST' : 'GET', headers: user ? { Authorization: 'Bearer ' + tokens[user] } : {}, body: body && JSON.stringify(body)
  });
  const incoming = (id, text, ago = 0) => ({
    contacts: [{ wa_id: phone, profile: { name: 'Ana' } }],
    messages: [{ id, from: phone, timestamp: String(Math.floor(Date.now() / 1000) - ago), type: 'text', text: { body: text } }]
  });
  return { sqlite, env, fetchWorker, hook, api, incoming };
}

test('WhatsApp webhook verifies the subscription and rejects forged events', async t => {
  const { fetchWorker, hook, api, incoming } = setup(t);
  const verify = token => fetchWorker('/api/whatsapp/webhook?hub.mode=subscribe&hub.challenge=12345&hub.verify_token=' + token);
  assert.equal(await (await verify('verify-for-tests')).text(), '12345');
  assert.equal((await verify('wrong')).status, 403);
  assert.equal((await hook(incoming('m1', 'Falso'), { secret: 'wrong' })).status, 403);
  assert.equal((await fetchWorker('/api/whatsapp/webhook', { method: 'POST', body: '{}' })).status, 403);
  assert.equal((await hook(incoming('m2', 'Otro número'), { phoneId: '222' })).status, 200);
  assert.deepEqual((await (await api('owner')).json()).messages, []);
});

test('WhatsApp messages are stored once and only the owner can read them', async t => {
  const { hook, api, incoming } = setup(t);
  for (let i = 0; i < 2; i++) assert.equal((await hook(incoming('m1', 'Hola'))).status, 200);
  await hook({ messages: [{ id: 'm2', from: phone, timestamp: '1', type: 'image', image: { caption: 'El tejado' } }, { id: 'm3', from: phone, type: 'reaction' }] });
  await hook({ message_echoes: [{ id: 'e1', from: '34600000001', to: phone, timestamp: '1', type: 'text', text: { body: 'Desde el móvil' } }] });
  assert.equal((await api(null)).status, 401);
  assert.deepEqual(await (await api('other')).json(), { enabled: false });
  assert.equal((await api('other', '', { id: 'local-0001', phone, text: 'Hola' })).status, 403);
  const { messages, cursor } = await (await api('owner')).json();
  assert.deepEqual(messages.map(row => [row.id, row.direction, row.text]), [
    ['m1', 'in', 'Hola'], ['m2', 'in', '[Foto · ábrelo en WhatsApp] El tejado'], ['e1', 'out', 'Desde el móvil']
  ]);
  assert.equal(messages[0].name, 'Ana');
  assert.deepEqual((await (await api('owner', '?after=' + cursor)).json()).messages, []);
});

test('WhatsApp replies are sent once and follow their delivery status', async t => {
  const { hook, api, incoming } = setup(t);
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    sent.push([url, init.headers.Authorization, JSON.parse(init.body)]);
    return Response.json({ messages: [{ id: 'wamid.1' }] });
  });
  await hook(incoming('m1', 'Hola'));
  const { cursor } = await (await api('owner')).json();
  const reply = { id: 'local-0001', phone, text: 'Voy mañana' };
  assert.equal((await api('owner', '', reply)).status, 201);
  assert.equal((await (await api('owner', '', reply)).json()).message.status, 'sent');
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], 'https://graph.facebook.com/v27.0/111/messages');
  assert.equal(sent[0][1], 'Bearer access-for-tests');
  assert.equal(sent[0][2].to, phone);
  assert.equal(sent[0][2].text.body, 'Voy mañana');
  const status = async value => {
    assert.equal((await hook({ statuses: [{ id: 'wamid.1', recipient_id: phone, status: value }] })).status, 200);
    return (await (await api('owner', '?after=' + cursor)).json()).messages.at(-1).status;
  };
  assert.equal(await status('read'), 'read');
  assert.equal(await status('delivered'), 'read');
});

test('WhatsApp explains closed windows, rejected messages and uncertain sends', async t => {
  const { sqlite, hook, api, incoming } = setup(t);
  let answer = () => Response.json({ error: { code: 131026 } }, { status: 400 });
  let calls = 0;
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async () => { calls++; return answer(); });
  await hook(incoming('old', 'Hola', 25 * 3600));
  const closed = await api('owner', '', { id: 'local-0001', phone, text: 'Hola' });
  assert.equal(closed.status, 409);
  assert.equal((await closed.json()).code, 'window');
  assert.equal(calls, 0);
  await hook(incoming('new', 'Sigo aquí'));
  const failed = (await (await api('owner', '', { id: 'local-0002', phone, text: 'Hola' })).json()).message;
  assert.equal(failed.status, 'failed');
  assert.match(failed.error, /no tenga WhatsApp/);
  answer = () => { throw new TypeError('network'); };
  for (let i = 0; i < 2; i++) {
    assert.equal((await (await api('owner', '', { id: 'local-0003', phone, text: 'Hola' })).json()).message.status, 'unknown');
  }
  assert.equal(calls, 2);
  sqlite.prepare("UPDATE whatsapp_messages SET status = 'sending' WHERE id = 'local-0003'").run();
  assert.equal((await hook({ statuses: [{ id: 'wamid.9', recipient_id: phone, status: 'sent' }] })).status, 503);
});

test('WhatsApp stays off without configuration and removes old messages', async t => {
  const off = setup(t, { WHATSAPP_APP_SECRET: '' });
  assert.equal((await off.hook(off.incoming('m1', 'Hola'))).status, 503);
  assert.deepEqual(await (await off.api('owner')).json(), { enabled: false });
  const { hook, api, incoming, env } = setup(t);
  await hook(incoming('old', 'Antiguo', 91 * 86400));
  await hook(incoming('new', 'Reciente'));
  await worker.scheduled({}, env);
  assert.deepEqual((await (await api('owner')).json()).messages.map(row => row.id), ['new']);
});
