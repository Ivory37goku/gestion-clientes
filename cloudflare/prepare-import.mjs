import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { sectionParts } from './sync.mjs';

const [path, destination, credentialsPath, attachmentsPath] = process.argv.slice(2);
if (!path || !destination || !credentialsPath) {
  throw new Error('Uso: node cloudflare/prepare-import.mjs origen.json datos.sql dispositivos.json [adjuntos.json]');
}

const records = JSON.parse(readFileSync(path, 'utf8'));
if (!Array.isArray(records) || !records.length) throw new Error('Se esperaba una lista de exportaciones.');
const sql = value => "'" + String(value).replaceAll("'", "''") + "'";
const lines = [];
const spool = 'sync_import_' + randomBytes(8).toString('hex');
let spoolUsed = false;
function sqlJson(value) {
  const literal = sql(value);
  if (Buffer.byteLength(literal) < 70_000) return literal;
  if (!spoolUsed) {
    lines.push('CREATE TABLE ' + spool + ' (position INTEGER PRIMARY KEY, value TEXT NOT NULL);');
    spoolUsed = true;
  }
  lines.push('DELETE FROM ' + spool + ';');
  const characters = Array.from(value);
  for (let offset = 0, index = 0; offset < characters.length; offset += 12000, index++) {
    lines.push('INSERT INTO ' + spool + ' VALUES (' +
      index + ',' + sql(characters.slice(offset, offset + 12000).join('')) + ');');
  }
  return "(SELECT group_concat(value, '') FROM (SELECT value FROM " + spool + " ORDER BY position))";
}
const devices = new Map();
const seen = new Set();
const required = new Set();
const mimeTypes = {
  pdf: 'application/pdf', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp'
};

for (const { app, user_id: subject, payload } of records) {
  if (!['clientes', 'laboral'].includes(app) ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(subject) ||
      !payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Exportación inválida.');
  }
  const key = app + ':' + subject;
  if (seen.has(key)) throw new Error('La exportación contiene dos copias del mismo espacio.');
  seen.add(key);
  if (!devices.has(subject)) {
    const secret = randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(secret).digest('hex');
    devices.set(subject, 'd1_' + secret);
    lines.push('INSERT INTO sync_accounts VALUES (' + sql(subject) + ') ON CONFLICT DO NOTHING;');
    lines.push('INSERT INTO sync_devices VALUES (' + [sql(hash), sql(subject), Date.now() + 90 * 86400000].join(',') + ');');
  }
  if (app === 'clientes') {
    for (const { attachment } of payload.documents || []) {
      if (attachment?.path) {
        if (!attachment.path.startsWith(subject + '/')) throw new Error('Un adjunto pertenece a otra cuenta.');
        required.add(attachment.path);
      }
    }
  }
  lines.push('INSERT INTO sync_heads VALUES (' + [sql(app), sql(subject), 1, sql('import')].join(',') + ');');
  for (const [section, value] of Object.entries(payload)) {
    for (const part of sectionParts(section, value)) {
      lines.push('INSERT INTO sync_parts VALUES (' +
        [sql(app), sql(subject), sql(section), part.position, sqlJson(part.value)].join(',') + ');');
    }
  }
}

if (attachmentsPath) {
  const attachments = JSON.parse(readFileSync(attachmentsPath, 'utf8'));
  if (!Array.isArray(attachments)) throw new Error('El inventario de adjuntos debe ser una lista.');
  for (const attachment of attachments) {
    if (!required.delete(attachment.path)) throw new Error('Hay un adjunto repetido o sin ficha vinculada.');
    const [subject, id] = attachment.path.split('/');
    const file = readFileSync(resolve(dirname(attachmentsPath), attachment.file));
    const hash = createHash('sha256').update(file).digest('hex');
    const mime = mimeTypes[id.split('.').at(-1)];
    if (!mime || id.split('.')[0] !== hash || !file.length || file.length > 2097152) {
      throw new Error('Un adjunto no coincide con su ficha o supera los 2 MB.');
    }
    for (let offset = 0, index = 0; offset < file.length; offset += 32768, index++) {
      const bytes = file.subarray(offset, offset + 32768).toString('hex');
      lines.push('INSERT INTO sync_files VALUES (' +
        [sql(subject), sql(id), index, sql(mime), "X'" + bytes + "'"].join(',') + ');');
    }
  }
}
if (required.size) throw new Error('Faltan ' + required.size + ' adjuntos en la copia. No se generó la importación.');

if (spoolUsed) lines.push('DROP TABLE ' + spool + ';');

writeFileSync(destination, lines.join('\n') + '\n', { mode: 0o600, flag: 'wx' });
writeFileSync(credentialsPath, JSON.stringify(Object.fromEntries(devices), null, 2) + '\n', { mode: 0o600, flag: 'wx' });
console.log('Importación preparada para %d espacios, con credenciales en un archivo separado.', seen.size);
