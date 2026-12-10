import { mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createWhatsApp } from '../desktop/whatsapp.mjs';
import relay from '../desktop/whatsapp-relay.cjs';

const { GC_WHATSAPP_RELAY_TOKEN: token, GC_WHATSAPP_DATA: storage } = process.env;
if (!/^[A-Za-z0-9_-]{32,128}$/.test(token || '') || !storage) {
  throw new Error('Configura GC_WHATSAPP_RELAY_TOKEN y GC_WHATSAPP_DATA.');
}
const directory = resolve(storage);
await mkdir(directory, { recursive: true, mode: 0o700 });
const database = new DatabaseSync(join(directory, 'inbox.sqlite'));
database.exec(`CREATE TABLE IF NOT EXISTS incoming (
  id TEXT PRIMARY KEY, phone TEXT NOT NULL, text TEXT NOT NULL, timestamp INTEGER NOT NULL
)`);
const insert = database.prepare('INSERT OR IGNORE INTO incoming VALUES (?, ?, ?, ?)');
const prune = database.prepare('DELETE FROM incoming WHERE id IN (SELECT id FROM incoming ORDER BY timestamp DESC, id LIMIT -1 OFFSET 500)');
const list = database.prepare('SELECT id, phone, text, timestamp FROM incoming ORDER BY timestamp DESC, id');
const service = await createWhatsApp(join(directory, 'session'), {
  reconnect: true,
  onIncoming({ id, phone, text, timestamp }) {
    const key = createHash('sha256').update(phone + ':' + id).digest('hex');
    if (insert.run(key, phone, text, Math.trunc(timestamp)).changes) prune.run();
  }
});
const port = Number(process.env.PORT || 47125);
const host = process.env.GC_WHATSAPP_HOST || '127.0.0.1';
const server = relay.startWhatsAppRelay(token, port, async () => service, () => list.all(), host);
server.once('listening', () => {
  console.log('Conector de WhatsApp disponible en el puerto ' + port);
  service.resume();
});
