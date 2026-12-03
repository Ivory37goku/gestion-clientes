const encoder = new TextEncoder();
const sessionDuration = 7 * 86400;
const tokenPattern = /^[0-9a-f]{64}$/;
const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

function randomToken() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

async function hash(value) {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}

async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 100000
  }, key, 256));
}

function equalHash(a, b) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

function readToken(request) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/i)?.[1];
  return token || null;
}

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

export async function sessionUser(request, db) {
  const token = readToken(request);
  if (!token) return null;
  return await db.prepare(
    'SELECT a.id, a.email FROM sync_sessions s JOIN sync_accounts a ON s.user_id = a.id WHERE s.token_hash = ? AND s.expires_at > ?'
  ).bind(await hash(token), nowSeconds()).first() || null;
}

async function allowAttempt(request, db, email) {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const period = Math.floor(nowSeconds() / 900);
  const scope = [await hash('ip:' + ip), await hash('email:' + email)];
  const counts = await db.batch(scope.map(key => db.prepare(
    'INSERT INTO sync_auth_attempts(key, period, attempts) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET attempts = CASE WHEN period = excluded.period THEN attempts + 1 ELSE 1 END, period = excluded.period RETURNING attempts'
  ).bind(key, period)));
  return counts[0].results[0].attempts <= 60 && counts[1].results[0].attempts <= 20;
}

async function startSession(db, user) {
  const token = randomToken();
  const expiresAt = nowSeconds() + sessionDuration;
  await db.batch([
    db.prepare('DELETE FROM sync_sessions WHERE user_id = ? AND expires_at <= ?').bind(user.id, nowSeconds()),
    db.prepare('INSERT INTO sync_sessions(token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .bind(await hash(token), user.id, expiresAt)
  ]);
  return { access_token: token, expires_at: expiresAt, user };
}

async function verifyEmail(db, email, password, code) {
  if (!tokenPattern.test(code || '') || password.length < 14) return null;
  const digest = await hash(code);
  const verification = await db.prepare(
    'SELECT user_id, email FROM sync_email_verifications WHERE token_hash = ? AND email = ? AND claimed_by IS NULL AND expires_at > ?'
  ).bind(digest, email, nowSeconds()).first();
  if (!verification) return null;
  const salt = randomToken();
  const verifier = await passwordHash(password, salt);
  const claim = randomToken();
  const result = await db.batch([
    db.prepare('UPDATE sync_email_verifications SET claimed_by = ? WHERE token_hash = ? AND claimed_by IS NULL AND expires_at > ? RETURNING user_id')
      .bind(claim, digest, nowSeconds()),
    db.prepare(`INSERT INTO sync_accounts(id, email, salt, password_hash)
      SELECT user_id, email, ?, ? FROM sync_email_verifications WHERE token_hash = ? AND claimed_by = ?
      ON CONFLICT(id) DO UPDATE SET salt = excluded.salt, password_hash = excluded.password_hash WHERE sync_accounts.email = excluded.email
      RETURNING id, email`).bind(salt, verifier, digest, claim),
    db.prepare('DELETE FROM sync_sessions WHERE user_id IN (SELECT user_id FROM sync_email_verifications WHERE token_hash = ? AND claimed_by = ?)')
      .bind(digest, claim)
  ]);
  return result[1].results[0] || null;
}

async function sendVerification(db, env, email) {
  const apiKey = env.BREVO_API_KEY?.trim();
  const sender = env.AUTH_FROM_EMAIL?.trim();
  if (!apiKey || !sender) {
    console.error('Brevo verification email is not configured');
    throw new Error('Email configuration missing');
  }
  const owner = await db.prepare(
    'SELECT id FROM sync_accounts WHERE email = ? UNION SELECT user_id AS id FROM sync_legacy_owners WHERE email = ?'
  ).bind(email, email).first();
  const userId = owner?.id || crypto.randomUUID();
  const code = randomToken();
  const tokenHash = await hash(code);
  const now = nowSeconds();
  const pending = await db.prepare(`INSERT INTO sync_email_verifications (token_hash, user_id, email, expires_at)
    VALUES (?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET token_hash = excluded.token_hash,
    user_id = excluded.user_id, expires_at = excluded.expires_at, claimed_by = NULL
    WHERE sync_email_verifications.claimed_by IS NOT NULL OR sync_email_verifications.expires_at <= ?
    RETURNING token_hash`).bind(tokenHash, userId, email, now + 900, now + 840).first();
  if (!pending) return;
  try {
    const delivery = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { email: sender, name: 'IVORY37' }, to: [{ email }], subject: 'Verifica tu cuenta IVORY37',
        textContent: 'Introduce este código en Gestión Clientes o Control Laboral dentro de los próximos 15 minutos. Si no solicitaste el código, puedes ignorar este mensaje.\n\n' + code
      }),
      redirect: 'manual'
    }).catch(error => {
      const message = String(error?.message || '');
      const category = /header|bytestring/i.test(message) ? 'invalid_headers'
        : /redirect/i.test(message) ? 'redirect' : 'network';
      console.error('Brevo verification request failed', { category });
      throw error;
    });
    if (!delivery.ok) {
      if (delivery.status >= 300 && delivery.status < 400) {
        const location = delivery.headers.get('Location');
        const target = location ? URL.parse(location, 'https://api.brevo.com/v3/smtp/email') : null;
        console.error('Brevo verification email redirected', {
          status: delivery.status, origin: target?.origin, path: target?.pathname
        });
        throw new Error('Email provider redirected the request');
      }
      const details = await delivery.json().catch(() => null);
      const providerCode = typeof details?.code === 'string' && /^[a-z_]{1,40}$/.test(details.code)
        ? details.code : 'unknown';
      console.error('Brevo verification email failed', { status: delivery.status, providerCode });
      throw new Error('Email could not be sent');
    }
  } catch (error) {
    await db.prepare('DELETE FROM sync_email_verifications WHERE token_hash = ?').bind(tokenHash).run();
    throw error;
  }
}

export async function authRequest(request, env, path, readJson, respond) {
  const db = env.SYNC_DB;
  if (path === '/api/auth/session' && request.method === 'GET') {
    const user = await sessionUser(request, db);
    return user ? respond({ user }) : respond({ error: 'Sesión caducada.' }, 401);
  }
  if (request.method !== 'POST') return respond({ error: 'Método no permitido.' }, 405);
  if (path === '/api/auth/logout') {
    const token = readToken(request);
    if (token) await db.prepare('DELETE FROM sync_sessions WHERE token_hash = ?').bind(await hash(token)).run();
    return respond({});
  }
  if (!['/api/auth/login', '/api/auth/verify', '/api/auth/send-code'].includes(path)) return respond({ error: 'Ruta no disponible.' }, 404);
  const body = await readJson(request, 4096);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  const sendCode = path === '/api/auth/send-code';
  if (!emailPattern.test(email) || email.length > 254 || (!sendCode && (!password || password.length > 256))) {
    return respond({ error: 'Correo o contraseña no válidos.' }, 400);
  }
  if (!await allowAttempt(request, db, email)) return respond({ error: 'Demasiados intentos. Prueba en unos minutos.' }, 429);
  if (sendCode) {
    await sendVerification(db, env, email);
    return respond({ sent: true });
  }
  let user;
  if (path === '/api/auth/verify') {
    user = await verifyEmail(db, email, password, body.code);
  } else {
    const account = await db.prepare('SELECT id, email, salt, password_hash FROM sync_accounts WHERE email = ?').bind(email).first();
    const verifier = await passwordHash(password, account?.salt || 'unregistered-account');
    if (equalHash(verifier, account?.password_hash || '0'.repeat(64)) && account) user = { id: account.id, email: account.email };
  }
  return user ? respond({ session: await startSession(db, user) }) : respond({ error: 'Los datos de acceso o el código no son válidos.' }, 401);
}
