import { deviceSubject, serveFile, serveSync } from './sync.mjs';

const proposalPath = '/api/quote-share';
const maxBodyBytes = 192_000;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const supabaseUrl = 'https://vpdpketyattbmzghujmv.supabase.co';
const supabaseKey = 'sb_publishable_HcKvGx1mUbvVck5KPZqeEg_Qk3NLEyW';
const allowedOrigins = new Set([
  'https://ivory37goku.github.io',
  'https://appassets.androidplatform.net'
]);

function response(request, body, status = 200) {
  const origin = request.headers.get('Origin');
  const headers = {
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Vary': 'Origin'
  };
  if (allowedOrigins.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
    headers['Access-Control-Max-Age'] = '86400';
  }
  if (body instanceof Blob) {
    headers['Content-Type'] = body.type;
    return new Response(body, { status, headers });
  }
  return Response.json(body, { status, headers });
}

async function hashToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function readJson(request) {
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
      if (total > maxBodyBytes) {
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

async function authenticatedUser(request) {
  const token = /^Bearer\s+(.+)$/i.exec(request.headers.get('Authorization') || '')?.[1];
  if (!token) return null;
  const result = await fetch(supabaseUrl + '/auth/v1/user', {
    headers: { apikey: supabaseKey, Authorization: 'Bearer ' + token },
    redirect: 'error'
  });
  if (!result.ok) return null;
  const user = await result.json();
  return typeof user.id === 'string' ? user : null;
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
  const subject = await deviceSubject(request, env.DB);
  const user = subject ? { id: subject } : await authenticatedUser(request);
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const syncApp = /^\/api\/sync\/(clientes|laboral)$/.exec(url.pathname)?.[1];
    const file = /^\/api\/attachments\/([a-f0-9]{64}\.(?:jpeg|png|webp|pdf))$/.exec(url.pathname)?.[1];
    const session = url.pathname === '/api/session';
    if (!syncApp && !file && !session && url.pathname !== proposalPath) return response(request, { error: 'Ruta no disponible.' }, 404);
    if (request.method === 'OPTIONS') {
      const origin = request.headers.get('Origin');
      if (!allowedOrigins.has(origin)) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: {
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
      const send = (body, status) => response(request, body, status);
      if (session && request.method === 'GET') {
        const subject = await deviceSubject(request, env.DB);
        return subject ? send({ user: { id: subject } }) : send({ error: 'Dispositivo sin autorización.' }, 401);
      }
      if (session) return send({ error: 'Método no permitido.' }, 405);
      if (file) return await serveFile(request, env.DB, file, send);
      if (syncApp) return await serveSync(request, env.DB, syncApp, send);
      if (request.method === 'GET') return await getProposal(request, env.DB, url.searchParams.get('token'), now);
      if (request.method === 'POST') {
        const body = await readJson(request);
        if (body?.action === 'respond') return await respondToProposal(request, env.DB, body, now);
        return await manageQuoteShare(request, env, body, now);
      }
      return response(request, { error: 'Método no permitido.' }, 405);
    } catch (error) {
      console.error('quote-share failed', error instanceof Error ? error.name : 'Error');
      return response(request, { error: 'No se pudo procesar la solicitud.' }, 500);
    }
  }
};
