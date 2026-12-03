const MAX_PART_BYTES = 1_000_000;
const MAX_BATCH_BYTES = 1_400_000;
const encoder = new TextEncoder();
const deviceToken = /^Bearer d1_([A-Za-z0-9_-]{43})$/;

export async function deviceSubject(request, db) {
  const credential = deviceToken.exec(request.headers.get('Authorization') || '');
  if (!credential) return null;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(credential[1])));
  const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  const device = await db.prepare('SELECT subject FROM sync_devices WHERE token_hash = ? AND expires_at > ?')
    .bind(hash, Date.now()).first();
  return device?.subject || null;
}

export function sectionParts(section, value) {
  if (!section || section.length > 100) throw new RangeError('Nombre de sección no válido.');
  function part(item, position) {
    const value = JSON.stringify(item);
    if (!value || encoder.encode(value).byteLength > MAX_PART_BYTES) {
      throw new RangeError('El registro excede el tamaño permitido.');
    }
    return { section, position, value };
  }
  if (!Array.isArray(value)) return [part(value, -2)];
  return [part(null, -1), ...value.map((value, position) => part(value, position))];
}

export function joinSections(rows) {
  const result = Object.create(null);
  for (const { section, position, value } of rows) {
    if (position === -2) result[section] = JSON.parse(value);
    else if (position === -1) result[section] = [];
    else result[section].push(JSON.parse(value));
  }
  return result;
}

const headSql = 'SELECT revision FROM sync_heads WHERE app = ? AND subject = ?';

async function readPatch(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new RangeError('Faltan los cambios.');
  const decoder = new TextDecoder();
  let length = 0;
  let json = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(json + decoder.decode());
      length += value.byteLength;
      if (length > MAX_BATCH_BYTES) {
        await reader.cancel();
        throw new RangeError('Divide la sincronización en bloques más pequeños.');
      }
      json += decoder.decode(value, { stream: true });
    }
  } finally { reader.releaseLock(); }
}

export async function serveSync(request, db, app, respond) {
  const subject = await deviceSubject(request, db);
  if (!subject) return respond({ error: 'Dispositivo sin autorización.' }, 401);
  if (request.method === 'GET') {
    const head = await db.prepare(headSql).bind(app, subject).first();
    const since = new URL(request.url).searchParams.get('revision');
    if (!head || since === String(head.revision)) return respond({ revision: head?.revision ?? 0 });
    const [current, parts] = await db.batch([
      db.prepare(headSql).bind(app, subject),
      db.prepare('SELECT section, position, value FROM sync_parts WHERE app = ? AND subject = ? ORDER BY section, position').bind(app, subject)
    ]);
    return respond({ revision: current.results[0].revision, payload: joinSections(parts.results) });
  }
  if (request.method !== 'POST') return respond({ error: 'Método no permitido.' }, 405);

  let revision, sections, remove;
  try {
    const change = await readPatch(request);
    if (!Number.isSafeInteger(change?.revision) || change.revision < 0 ||
        !change.sections || typeof change.sections !== 'object' || Array.isArray(change.sections)) {
      throw new RangeError('Cambios no válidos.');
    }
    revision = change.revision;
    sections = Object.entries(change.sections).map(([name, value]) => [name, sectionParts(name, value)]);
    remove = change.remove ?? [];
    const updated = new Set(sections.map(([name]) => name));
    if (!Array.isArray(remove) || remove.some(name => typeof name !== 'string' || !name || name.length > 100 || updated.has(name)) ||
      !(sections.length || remove.length) || sections.length + remove.length > 30) {
      throw new RangeError('Divide la sincronización en bloques más pequeños.');
    }
  } catch (error) {
    return respond({ error: error instanceof RangeError ? error.message : 'Cambios no válidos.' }, 400);
  }

  const write = crypto.randomUUID();
  const ownsWrite = 'EXISTS (SELECT 1 FROM sync_heads WHERE app = ? AND subject = ? AND write_id = ?)';
  const statements = [
    db.prepare("INSERT INTO sync_heads VALUES (?, ?, 0, '') ON CONFLICT(app, subject) DO NOTHING").bind(app, subject),
    db.prepare('UPDATE sync_heads SET revision = revision + 1, write_id = ? WHERE app = ? AND subject = ? AND revision = ?')
      .bind(write, app, subject, revision)
  ];
  for (const [section, parts] of sections) {
    statements.push(db.prepare('DELETE FROM sync_parts WHERE app = ? AND subject = ? AND section = ? AND ' + ownsWrite)
      .bind(app, subject, section, app, subject, write));
    let batch = [];
    let batchSize = 2;
    const flush = () => {
      if (!batch.length) return;
      statements.push(db.prepare(
        "INSERT INTO sync_parts SELECT ?, ?, ?, json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?) WHERE " + ownsWrite
      ).bind(app, subject, section, '[' + batch.join(',') + ']', app, subject, write));
      batch = [];
      batchSize = 2;
    };
    for (const part of parts) {
      const row = JSON.stringify([part.position, part.value]);
      const rowSize = encoder.encode(row).byteLength + 1;
      if (rowSize > MAX_PART_BYTES) {
        statements.push(db.prepare('INSERT INTO sync_parts SELECT ?, ?, ?, ?, ? WHERE ' + ownsWrite)
          .bind(app, subject, section, part.position, part.value, app, subject, write));
        continue;
      }
      if (batchSize + rowSize > MAX_PART_BYTES) flush();
      batch.push(row);
      batchSize += rowSize;
    }
    flush();
  }
  for (const section of new Set(remove)) {
    statements.push(db.prepare('DELETE FROM sync_parts WHERE app = ? AND subject = ? AND section = ? AND ' + ownsWrite)
      .bind(app, subject, section, app, subject, write));
  }
  if (statements.length > 48) return respond({ error: 'Divide la sincronización en bloques más pequeños.' }, 400);
  const result = await db.batch(statements);
  if (!result[1].meta.changes) return respond({ error: 'La nube cambió. Descarga y combina antes de reintentar.' }, 409);
  return respond({ revision: revision + 1 });
}

export async function serveFile(request, db, id, respond) {
  const subject = await deviceSubject(request, db);
  if (!subject) return respond({ error: 'Dispositivo sin autorización.' }, 401);
  if (request.method === 'GET') {
    const { results } = await db.prepare(
      'SELECT bytes, content_type FROM sync_files WHERE subject = ? AND id = ? ORDER BY position'
    ).bind(subject, id).all();
    if (!results.length) return respond({ error: 'Adjunto no encontrado.' }, 404);
    return respond(new Blob(results.map(record => new Uint8Array(record.bytes)), { type: results[0].content_type }));
  }
  if (request.method !== 'POST') return respond({ error: 'Método no permitido.' }, 405);
  const mime = request.headers.get('Content-Type');
  if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
    return respond({ error: 'Formato de adjunto no compatible.' }, 415);
  }
  const reader = request.body?.getReader();
  if (!reader) return respond({ error: 'El adjunto está vacío.' }, 400);
  const maxBytes = 2 * 1024 * 1024;
  const bytes = new Uint8Array(maxBytes);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > maxBytes) {
        await reader.cancel();
        return respond({ error: 'El adjunto supera los 2 MB.' }, 413);
      }
      bytes.set(value, length);
      length += value.byteLength;
    }
  } finally { reader.releaseLock(); }
  if (!length) return respond({ error: 'El adjunto está vacío.' }, 400);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.subarray(0, length)));
  const hex = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
  if (id !== hex + '.' + mime.split('/')[1]) return respond({ error: 'El identificador del archivo no coincide.' }, 400);
  const statements = [];
  for (let offset = 0, position = 0; offset < length; offset += 524288, position++) {
    statements.push(db.prepare('INSERT INTO sync_files VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
      .bind(subject, id, position, mime, bytes.slice(offset, Math.min(offset + 524288, length)).buffer));
  }
  await db.batch(statements);
  return respond({ path: subject + '/' + id }, 201);
}
