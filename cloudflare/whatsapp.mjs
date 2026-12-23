import { sessionUser } from './accounts.mjs';

export const webhookPath = '/api/whatsapp/webhook';
export const messagesPath = '/api/sync/whatsapp';

const encoder = new TextEncoder();
const maxWebhookBytes = 3 * 1024 * 1024;
const replyWindow = 24 * 3600 * 1000;
const retentionDays = 90;
const maxReceived = 5000;
const statusRank = { sending: 0, unknown: 1, sent: 2, delivered: 3, read: 4 };
const mediaNames = {
  image: 'Foto', video: 'Vídeo', audio: 'Audio', document: 'Documento', sticker: 'Sticker',
  contacts: 'Contacto', location: 'Ubicación'
};
// Nunca retrocede, aunque se borren los mensajes más recientes.
const nextRevision = '(SELECT MAX(COALESCE(MAX(revision), 0) + 1, ?) FROM whatsapp_messages)';
const publicColumns = 'id, direction, phone, name, text, status, error, created_at, revision';

function settings(env) {
  const value = name => String(env[name] || '').trim();
  const config = {
    phoneId: value('WHATSAPP_PHONE_NUMBER_ID'),
    accessToken: value('WHATSAPP_ACCESS_TOKEN'),
    appSecret: value('WHATSAPP_APP_SECRET'),
    verifyToken: value('WHATSAPP_VERIFY_TOKEN'),
    owner: value('WHATSAPP_OWNER_EMAIL').toLowerCase()
  };
  const version = value('WHATSAPP_API_VERSION');
  return Object.values(config).every(Boolean)
    ? { ...config, version: /^v\d+\.\d+$/.test(version) ? version : 'v27.0' }
    : null;
}

async function readBody(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function validSignature(header, body, secret) {
  const hex = /^sha256=([0-9a-f]{64})$/i.exec(header || '')?.[1];
  if (!hex) return false;
  const signature = Uint8Array.from(hex.match(/../g), byte => parseInt(byte, 16));
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, signature, body);
}

async function sameText(a, b) {
  const [first, second] = await Promise.all([a, b].map(async value =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))));
  let difference = 0;
  first.forEach((byte, index) => { difference |= byte ^ second[index]; });
  return difference === 0;
}

const digitsOnly = value => String(value || '').replace(/\D/g, '').slice(0, 15);
const list = value => Array.isArray(value) ? value : [];

function sentAt(timestamp) {
  const seconds = Number(timestamp);
  const valid = Number.isFinite(seconds) && seconds > 0 && seconds * 1000 < Date.now() + 86400000;
  return new Date(valid ? seconds * 1000 : Date.now()).toISOString();
}

function messageText(message) {
  const text = message.text?.body || message.body || message.button?.text ||
    message.interactive?.button_reply?.title || message.interactive?.list_reply?.title;
  if (typeof text === 'string' && text) return text.slice(0, 4096);
  const media = mediaNames[message.type];
  if (!media) return message.type === 'text' ? '' : 'Mensaje que solo se puede ver en WhatsApp';
  const caption = message[message.type]?.caption;
  return ('[' + media + ' · ábrelo en WhatsApp]' + (typeof caption === 'string' && caption ? ' ' + caption : '')).slice(0, 4096);
}

async function receive(request, env, config) {
  const url = new URL(request.url);
  const plain = (body, status) => new Response(body, {
    status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });
  if (!config) return plain('No configurado', 503);
  if (request.method === 'GET') {
    const valid = url.searchParams.get('hub.mode') === 'subscribe' &&
      await sameText(url.searchParams.get('hub.verify_token') || '', config.verifyToken);
    const challenge = url.searchParams.get('hub.challenge') || '';
    return valid && /^[\w-]{1,200}$/.test(challenge) ? plain(challenge, 200) : plain('Prohibido', 403);
  }
  if (request.method !== 'POST') return plain('Método no permitido', 405);
  const body = await readBody(request, maxWebhookBytes);
  if (!body || !await validSignature(request.headers.get('X-Hub-Signature-256'), body, config.appSecret)) return plain('Prohibido', 403);
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(body)); } catch { return plain('JSON no válido', 400); }

  const db = env.SYNC_DB;
  const statements = [];
  const statuses = [];
  const insert = (message, direction, phone, name) => {
    const text = messageText(message);
    if (typeof message.id !== 'string' || !message.id || message.id.length > 512 || !phone || !text) return;
    // Un envío hecho desde la app ya está guardado con este mismo wamid.
    statements.push(db.prepare(
      `INSERT INTO whatsapp_messages(id, wamid, direction, phone, name, text, status, created_at, revision)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ${nextRevision} WHERE true ON CONFLICT DO NOTHING`
    ).bind(message.id, message.id, direction, phone, name, text, direction === 'in' ? 'received' : 'sent', sentAt(message.timestamp), Date.now()));
  };
  for (const entry of list(payload?.entry)) {
    for (const change of list(entry?.changes)) {
      const value = change?.value;
      if (String(value?.metadata?.phone_number_id || '') !== config.phoneId) continue;
      const names = new Map(list(value.contacts).map(contact =>
        [digitsOnly(contact?.wa_id), String(contact?.profile?.name || '').slice(0, 160)]));
      for (const message of list(value.messages)) {
        if (!message || ['reaction', 'system', 'edit', 'revoke'].includes(message.type)) continue;
        const phone = digitsOnly(message.from);
        insert(message, 'in', phone, names.get(phone) || '');
      }
      // Respuestas escritas en la app WhatsApp Business con el mismo número.
      for (const message of list(value.message_echoes)) {
        if (!message || ['reaction', 'edit', 'revoke'].includes(message.type)) continue;
        insert(message, 'out', digitsOnly(message.to), '');
      }
      statuses.push(...list(value.statuses));
    }
  }
  if (statements.length) await db.batch(statements);
  for (const status of statuses) {
    if (!['sent', 'delivered', 'read', 'failed'].includes(status?.status) || typeof status.id !== 'string') continue;
    const message = await db.prepare('SELECT id, status FROM whatsapp_messages WHERE wamid = ? AND direction = ?').bind(status.id, 'out').first();
    if (!message) {
      // El aviso puede llegar antes de guardar la respuesta de Meta: se pide que lo repita.
      const pending = await db.prepare(
        "SELECT id FROM whatsapp_messages WHERE phone = ? AND status = 'sending' AND created_at > ? LIMIT 1"
      ).bind(digitsOnly(status.recipient_id), new Date(Date.now() - 120000).toISOString()).first();
      if (pending) return plain('Reintentar', 503);
      continue;
    }
    if (message.status === 'failed') continue;
    if (status.status !== 'failed' && statusRank[status.status] <= statusRank[message.status]) continue;
    const error = status.status === 'failed' ? failureText(list(status.errors)[0]) : '';
    await db.prepare(`UPDATE whatsapp_messages SET status = ?, error = ?, revision = ${nextRevision} WHERE id = ?`)
      .bind(status.status, error, Date.now(), message.id).run();
  }
  return plain('OK', 200);
}

function failureText(error) {
  const code = Number(error?.code) || 0;
  if (code === 131047) return 'Han pasado más de 24 horas desde el último mensaje del cliente.';
  if (code === 131026) return 'WhatsApp no pudo entregarlo. Puede que ese número no tenga WhatsApp.';
  if (code === 131042) return 'Revisa el método de pago de WhatsApp en Meta.';
  if (code === 190) return 'La clave de acceso de WhatsApp ha caducado o no es válida.';
  return 'WhatsApp rechazó el mensaje' + (code ? ' (código ' + code + ')' : '') + '.';
}

async function readMessages(db, url) {
  const after = Number(url.searchParams.get('after'));
  if (Number.isSafeInteger(after) && after > 0) {
    const { results } = await db.prepare(
      `SELECT ${publicColumns} FROM whatsapp_messages WHERE revision > ? ORDER BY revision LIMIT 500`
    ).bind(after).all();
    return { enabled: true, messages: results, cursor: results.at(-1)?.revision || after, more: results.length === 500 };
  }
  const { results } = await db.prepare(
    `SELECT ${publicColumns} FROM whatsapp_messages ORDER BY revision DESC LIMIT 1000`
  ).bind().all();
  return { enabled: true, messages: results.reverse(), cursor: results.at(-1)?.revision || 0, more: false };
}

async function sendMessage(db, config, body) {
  const id = typeof body?.id === 'string' && /^[\w-]{8,80}$/.test(body.id) ? body.id : '';
  const phone = typeof body?.phone === 'string' && /^[1-9]\d{6,14}$/.test(body.phone) ? body.phone : '';
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!id || !phone || !text || text.length > 4096) return [{ error: 'Mensaje no válido.' }, 400];
  const read = () => db.prepare(`SELECT ${publicColumns} FROM whatsapp_messages WHERE id = ?`).bind(id).first();
  const existing = await read();
  if (existing) return [{ message: existing }, 200];
  const now = new Date();
  const last = await db.prepare(
    "SELECT MAX(created_at) AS created_at FROM whatsapp_messages WHERE phone = ? AND direction = 'in'"
  ).bind(phone).first();
  if (!last?.created_at || now.getTime() - Date.parse(last.created_at) >= replyWindow) {
    return [{ code: 'window', error: 'Han pasado más de 24 horas desde el último mensaje del cliente. Ábrelo en WhatsApp para escribirle.' }, 409];
  }
  const reserved = await db.prepare(
    `INSERT INTO whatsapp_messages(id, direction, phone, text, status, created_at, revision)
     SELECT ?, 'out', ?, ?, 'sending', ?, ${nextRevision} WHERE true ON CONFLICT DO NOTHING RETURNING id`
  ).bind(id, phone, text, now.toISOString(), now.getTime()).first();
  if (!reserved) return [{ message: await read() }, 200];

  let status = 'unknown';
  let wamid = null;
  let error = 'No se pudo confirmar el envío. Compruébalo en WhatsApp antes de repetirlo.';
  try {
    const delivery = await fetch(`https://graph.facebook.com/${config.version}/${encodeURIComponent(config.phoneId)}/messages`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + config.accessToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, type: 'text', text: { preview_url: false, body: text }
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(15000)
    });
    const result = await delivery.json().catch(() => null);
    if (delivery.ok && typeof result?.messages?.[0]?.id === 'string') {
      status = 'sent';
      wamid = result.messages[0].id;
      error = '';
    } else if (delivery.status >= 400 && delivery.status < 500) {
      status = 'failed';
      error = failureText(result?.error);
    }
    if (status !== 'sent') console.error('WhatsApp send failed', { status: delivery.status, code: Number(result?.error?.code) || 0 });
  } catch (failure) {
    console.error('WhatsApp send failed', { category: failure?.name === 'TimeoutError' ? 'timeout' : 'network' });
  }
  // Si el eco del mensaje se adelantó, sobra: manda la fila reservada por la app.
  const statements = wamid ? [db.prepare('DELETE FROM whatsapp_messages WHERE id = ?').bind(wamid)] : [];
  statements.push(db.prepare(
    `UPDATE whatsapp_messages SET status = ?, wamid = ?, error = ?, revision = ${nextRevision} WHERE id = ?`
  ).bind(status, wamid, error, Date.now(), id));
  await db.batch(statements);
  return [{ message: await read() }, status === 'sent' ? 201 : 200];
}

export async function whatsappRequest(request, env, readJson, respond) {
  const config = settings(env);
  const url = new URL(request.url);
  if (url.pathname === webhookPath) return receive(request, env, config);
  const user = await sessionUser(request, env.SYNC_DB);
  if (!user) return respond({ error: 'Inicia sesión para usar WhatsApp.' }, 401);
  // Cualquiera puede crear una cuenta: solo la del dueño ve estos mensajes.
  const allowed = config && user.email.toLowerCase() === config.owner;
  if (request.method === 'GET') return respond(allowed ? await readMessages(env.SYNC_DB, url) : { enabled: false });
  if (request.method !== 'POST') return respond({ error: 'Método no permitido.' }, 405);
  if (!allowed) return respond({ error: 'WhatsApp no está activado en esta cuenta.' }, 403);
  const [body, status] = await sendMessage(env.SYNC_DB, config, await readJson(request, 32_000));
  return respond(body, status);
}

export async function cleanWhatsappMessages(db, now = Date.now()) {
  await db.batch([
    db.prepare('DELETE FROM whatsapp_messages WHERE created_at <= ?').bind(new Date(now - retentionDays * 86400000).toISOString()),
    db.prepare("DELETE FROM whatsapp_messages WHERE id IN (SELECT id FROM whatsapp_messages WHERE direction = 'in' ORDER BY created_at DESC LIMIT -1 OFFSET ?)").bind(maxReceived)
  ]);
}
