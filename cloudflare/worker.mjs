import { authRequest, sessionUser } from './accounts.mjs';
import { cleanWhatsappMessages, messagesPath, webhookPath, whatsappRequest } from './whatsapp.mjs';

const proposalPath = '/api/quote-share';
const attachmentPath = '/api/sync/attachments';
const maxAttachmentBytes = 2 * 1024 * 1024;
const syncTables = new Map([
  ['/api/sync/gestion-clientes', { name: 'gestion_clientes', version: 'updated_at' }],
  ['/api/sync/control-laboral', { name: 'ivory37_sync', version: 'revision' }]
]);
const maxBodyBytes = 192_000;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const allowedOrigins = new Set([
  'https://ivory37goku.github.io',
  'https://appassets.androidplatform.net'
]);

const apiPolicy = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; sandbox";

function response(request, body, status = 200) {
  const origin = corsOrigin(request);
  const headers = {
    'Content-Security-Policy': apiPolicy,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Vary': 'Origin'
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return Response.json(body, { status, headers });
}

async function hashToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function readJson(request, maxBytes = maxBodyBytes) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let total = 0;
  let content = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(content + decoder.decode());
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      content += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function corsOrigin(request) {
  const origin = request.headers.get('Origin');
  // The installed Electron apps load their bundled HTML from file URLs.
  const path = new URL(request.url).pathname;
  const syncFromDesktop = origin === 'null' && (path.startsWith('/api/sync/') || path.startsWith('/api/auth/') || path === proposalPath);
  return allowedOrigins.has(origin) || syncFromDesktop ? origin : null;
}

function cleanText(value, limit = 500) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

function publicPayload(value) {
  if (!value || typeof value !== 'object' || value.version !== 1 || !value.quote || !value.company) {
    throw new Error('Propuesta no válida.');
  }
  const quote = value.quote;
  const items = Array.isArray(quote.items) ? quote.items.slice(0, 100).map(line => ({
    category: cleanText(line?.category, 80),
    description: cleanText(line?.description, 300),
    quantity: Number(line?.quantity) || 0,
    unit: cleanText(line?.unit, 40),
    unitPrice: Number(line?.unitPrice) || 0,
    amount: Number(line?.amount) || 0
  })) : [];
  const payload = {
    version: 1,
    company: {
      name: cleanText(value.company.name, 160),
      phone: cleanText(value.company.phone, 80),
      email: cleanText(value.company.email, 200),
      brand: value.company.brand && typeof value.company.brand === 'object' ? value.company.brand : {}
    },
    clientName: cleanText(value.clientName, 160),
    quote: {
      title: cleanText(quote.title, 200),
      number: cleanText(quote.number, 100),
      date: cleanText(quote.date, 30),
      validUntil: cleanText(quote.validUntil, 30),
      taxName: cleanText(quote.taxName, 40),
      taxRate: Number(quote.taxRate) || 0,
      amount: Number(quote.amount) || 0,
      total: Number(quote.total) || 0,
      clientTerms: cleanText(quote.clientTerms, 5000),
      items
    },
    solar: value.solar && typeof value.solar === 'object' ? value.solar : null
  };
  if (new TextEncoder().encode(JSON.stringify(payload)).byteLength > 180_000) {
    throw new Error('La propuesta es demasiado grande.');
  }
  return payload;
}

function tokenString() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  bytes.forEach(value => { binary += String.fromCharCode(value); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function getProposal(request, db, token, now) {
  if (!tokenPattern.test(token || '')) return response(request, { error: 'Enlace no disponible.' }, 404);
  const proposal = await db.prepare(
    'SELECT public_snapshot, customer_decision FROM quote_shares WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?'
  ).bind(await hashToken(token), now).first();
  if (!proposal) return response(request, { error: 'Enlace no disponible.' }, 404);
  return response(request, {
    payload: JSON.parse(proposal.public_snapshot),
    responseEnabled: true,
    customerDecision: proposal.customer_decision
  });
}

async function respondToProposal(request, db, body, now) {
  if (!body || body.action !== 'respond' || !tokenPattern.test(body.token || '')) {
    return response(request, { error: 'Solicitud no válida.' }, 400);
  }
  const { decision } = body;
  const comment = cleanText(body.comment, 1000);
  if (!['accepted', 'changes'].includes(decision) || (decision === 'changes' && !comment)) {
    return response(request, { error: 'Respuesta no válida.' }, 400);
  }
  const saved = await db.prepare(
    'UPDATE quote_shares SET customer_decision = ?, customer_comment = ?, responded_at = ? WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ? AND customer_decision IS NULL RETURNING customer_decision'
  ).bind(decision, comment, now, await hashToken(body.token), now).first();
  if (!saved) return response(request, { error: 'El enlace no admite nuevas respuestas.' }, 409);
  return response(request, { customerDecision: saved.customer_decision }, 201);
}

async function manageQuoteShare(request, env, body, now) {
  const user = await sessionUser(request, env.SYNC_DB);
  if (!user) return response(request, { error: 'Inicia sesión para gestionar enlaces.' }, 401);
  const db = env.DB;
  const workspaceId = 'gc-' + user.id;
  await db.prepare('INSERT INTO workspaces (id, owner_subject) VALUES (?, ?) ON CONFLICT(owner_subject) DO NOTHING')
    .bind(workspaceId, user.id).run();
  const workspace = await db.prepare('SELECT id FROM workspaces WHERE owner_subject = ?').bind(user.id).first();
  if (!workspace) throw new Error('No se pudo abrir el espacio de trabajo.');

  if (body.action === 'create') {
    const quoteId = cleanText(body.quoteId, 160);
    const payload = publicPayload(body.payload);
    if (!quoteId) return response(request, { error: 'Falta el identificador del presupuesto.' }, 400);
    const count = await db.prepare(
      'SELECT COUNT(*) AS count FROM quote_shares WHERE workspace_id = ? AND quote_id = ? AND revoked_at IS NULL AND expires_at > ?'
    ).bind(workspace.id, quoteId, now).first();
    if (count.count >= 30) return response(request, { error: 'Límite de enlaces activos alcanzado.' }, 429);
    const token = tokenString();
    const id = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 90 * 86400000).toISOString();
    await db.prepare(
      'INSERT INTO quote_shares(id,workspace_id,quote_id,token_hash,public_snapshot,created_at,expires_at) VALUES(?,?,?,?,?,?,?)'
    ).bind(id, workspace.id, quoteId, await hashToken(token), JSON.stringify(payload), now, expiresAt).run();
    return response(request, { id, token, expiresAt }, 201);
  }
  if (body.action === 'revoke') {
    const result = await db.prepare(
      'UPDATE quote_shares SET revoked_at = ? WHERE id = ? AND workspace_id = ? AND revoked_at IS NULL RETURNING id'
    ).bind(now, cleanText(body.shareId, 80), workspace.id).first();
    return result ? response(request, { revoked: true }) : response(request, { error: 'Enlace no encontrado.' }, 404);
  }
  if (body.action === 'responses') {
    const rows = await db.prepare(
      'SELECT id, created_at, customer_decision, customer_comment, responded_at FROM quote_shares WHERE workspace_id = ? AND quote_id = ? AND customer_decision IS NOT NULL ORDER BY created_at DESC LIMIT 50'
    ).bind(workspace.id, cleanText(body.quoteId, 160)).all();
    return response(request, { responses: rows.results || [] });
  }
  return response(request, { error: 'Acción no reconocida.' }, 400);
}

async function readAttachment(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(maxAttachmentBytes);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return bytes.slice(0, length);
      if (length + value.byteLength > maxAttachmentBytes) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, length);
      length += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
}

async function syncAttachment(request, db, url) {
  const user = await sessionUser(request, db);
  if (!user) return response(request, { error: 'Inicia sesión para acceder a adjuntos.' }, 401);
  const filename = url.searchParams.get('file');
  const match = /^([a-f0-9]{64})[.](pdf|jpeg|png|webp)$/.exec(filename || '');
  if (!match) return response(request, { error: 'Nombre de archivo no válido.' }, 400);
  const contentType = match[2] === 'pdf' ? 'application/pdf' : 'image/' + match[2];
  if (request.method === 'GET') {
    const { results } = await db.prepare(
      'SELECT content FROM sync_attachments WHERE user_id = ? AND filename = ? ORDER BY part'
    ).bind(user.id, filename).all();
    if (!results.length) return response(request, { error: 'Adjunto no encontrado.' }, 404);
    const headers = response(request, {}).headers;
    headers.set('Content-Type', contentType);
    headers.set('Content-Disposition', 'attachment');
    const file = new Blob(results.map(row => new Uint8Array(row.content)));
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
    const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    if (hash !== match[1]) {
      return response(request, { error: 'El adjunto almacenado está incompleto o dañado.' }, 409);
    }
    return new Response(file, { headers });
  }
  if (request.method !== 'POST') return response(request, { error: 'Método no permitido.' }, 405);
  const content = await readAttachment(request);
  if (!content?.length) return response(request, { error: 'Archivo vacío o superior a 2 MB.' }, 400);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', content));
  const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== match[1]) return response(request, { error: 'El contenido no coincide con el identificador.' }, 400);
  const statements = [];
  for (let offset = 0; offset < content.length; offset += 512 * 1024) {
    statements.push(db.prepare(
      'INSERT INTO sync_attachments (user_id, filename, content_type, part, content) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING'
    ).bind(user.id, filename, contentType, statements.length, content.slice(offset, offset + 512 * 1024).buffer));
  }
  await db.batch(statements);
  return response(request, { stored: true }, 201);
}

async function syncData(request, db, url, table) {
  const user = await sessionUser(request, db);
  if (!user) return response(request, { error: 'Inicia sesión para sincronizar.' }, 401);
  const { name, version } = table;
  const revisioned = version === 'revision';
  const columns = revisioned ? 'revision, updated_at' : 'updated_at';
  if (request.method === 'GET') {
    const known = url.searchParams.get('known');
    const row = await db.prepare(
      `SELECT ${columns}, CASE WHEN CAST(${version} AS TEXT) = ? THEN NULL ELSE payload END AS payload FROM ${name} WHERE user_id = ?`
    ).bind(known, user.id).first();
    if (!row) return response(request, { data: null });
    if (row.payload === null) return response(request, { unchanged: true });
    return response(request, { data: { ...row, payload: JSON.parse(row.payload) } });
  }
  if (request.method !== 'POST') return response(request, { error: 'Método no permitido.' }, 405);
  const body = await readJson(request, 1_900_000);
  const previous = body?.previous;
  const validPrevious = previous === null || (revisioned
    ? Number.isSafeInteger(previous) && previous > 0
    : typeof previous === 'string' && Number.isFinite(Date.parse(previous)));
  if (!validPrevious || !body?.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
    return response(request, { error: 'Datos de sincronización no válidos o demasiado grandes.' }, 400);
  }
  const timestamp = new Date(Math.max(Date.now(), !revisioned && previous ? Date.parse(previous) + 1 : 0)).toISOString();
  const payload = JSON.stringify(body.payload);
  const statement = previous === null
    ? db.prepare(`INSERT INTO ${name} (user_id, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO NOTHING RETURNING ${columns}`)
      .bind(user.id, payload, timestamp)
    : db.prepare(`UPDATE ${name} SET payload = ?, updated_at = ?${revisioned ? ', revision = revision + 1' : ''} WHERE user_id = ? AND ${version} = ? RETURNING ${columns}`)
      .bind(payload, timestamp, user.id, previous);
  const data = await statement.first();
  return data ? response(request, { data }) : response(request, { error: 'Los datos remotos han cambiado.' }, 409);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const syncTable = syncTables.get(url.pathname);
    const auth = url.pathname.startsWith('/api/auth/');
    const whatsapp = url.pathname === webhookPath || url.pathname === messagesPath;
    if (!auth && !whatsapp && !syncTable && url.pathname !== proposalPath && url.pathname !== attachmentPath) return response(request, { error: 'Ruta no disponible.' }, 404);
    if (request.method === 'OPTIONS') {
      const origin = corsOrigin(request);
      if (!origin) return new Response(null, { status: 403, headers: { 'Content-Security-Policy': apiPolicy } });
      return new Response(null, {
        status: 204,
        headers: {
          'Content-Security-Policy': apiPolicy,
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Max-Age': '86400',
          'Vary': 'Origin'
        }
      });
    }
    const now = new Date().toISOString();
    try {
      if (auth) return await authRequest(request, env, url.pathname, readJson, (body, status) => response(request, body, status));
      if (whatsapp) return await whatsappRequest(request, env, readJson, (body, status) => response(request, body, status));
      if (url.pathname === attachmentPath) return await syncAttachment(request, env.SYNC_DB, url);
      if (syncTable) return await syncData(request, env.SYNC_DB, url, syncTable);
      if (request.method === 'GET') return await getProposal(request, env.DB, url.searchParams.get('token'), now);
      if (request.method === 'POST') {
        const body = await readJson(request);
        if (body?.action === 'respond') return await respondToProposal(request, env.DB, body, now);
        return await manageQuoteShare(request, env, body, now);
      }
      return response(request, { error: 'Método no permitido.' }, 405);
    } catch (error) {
      const frames = error instanceof Error
        ? (error.stack || '').split('\n').slice(1, 4).map(line => line.match(/[A-Za-z_$][\w$]*(?= \()/)?.[0] || 'unknown')
        : [];
      console.error('gestion-clientes-api failed', error instanceof Error ? error.name : 'Error', frames);
      return response(request, { error: 'No se pudo procesar la solicitud.' }, 500);
    }
  },
  async scheduled(event, env) {
    await cleanWhatsappMessages(env.SYNC_DB);
  }
};
