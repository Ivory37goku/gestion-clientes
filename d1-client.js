(function (global) {
  'use strict';

  function createClient(base, app) {
    const endpoint = new URL(base);
    if (endpoint.protocol !== 'https:' && endpoint.hostname !== 'localhost' && endpoint.hostname !== '127.0.0.1') {
      throw new Error('D1 requiere una conexión segura.');
    }
    const key = 'ivory37_d1_session_' + app;
    const listeners = new Set();
    let session = null;
    let known = null;
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (/^d1_[A-Za-z0-9_-]{43}$/.test(saved?.access_token) && saved.user?.id) session = saved;
    } catch (_) { /* A damaged session can be entered again. */ }
    const unsupported = async () => ({ error: { message: 'El código de acceso a D1 se configura al migrar la cuenta.' } });
    const rowDate = revision => new Date(revision).toISOString();

    async function request(path, { method = 'GET', body, type, token = session?.access_token, binary = false } = {}) {
      const headers = { Authorization: 'Bearer ' + (token || '') };
      if (type) headers['Content-Type'] = type;
      try {
        const response = await fetch(new URL(path, endpoint.origin), { method, headers, body, cache: 'no-store', redirect: 'error' });
        if (response.ok && binary) return { data: await response.blob() };
        const data = await response.json();
        if (response.ok) return { data };
        return { error: { message: data.error || 'D1 no está disponible.', status: response.status } };
      } catch (_) { return { error: { message: 'No se pudo conectar con D1.' } }; }
    }

    function recordSession(next, event) {
      known = null;
      session = next;
      try {
        if (next) localStorage.setItem(key, JSON.stringify(next));
        else localStorage.removeItem(key);
      } catch (_) { /* The session remains available in this tab. */ }
      listeners.forEach(callback => callback(event, session));
    }

    const auth = {
      async getSession() { return { data: { session } }; },
      async getUser() { return { data: { user: session?.user || null } }; },
      async signInWithPassword({ email, password }) {
        const token = String(password || '').trim();
        if (!/^d1_[A-Za-z0-9_-]{43}$/.test(token)) return { error: { message: 'Introduce tu código de acceso a D1.' } };
        const result = await request('/api/session', { token });
        if (result.error) return result;
        const user = { id: result.data.user.id, email };
        const next = { access_token: token, user };
        recordSession(next, 'SIGNED_IN');
        return { data: { session: next, user } };
      },
      async signOut() { recordSession(null, 'SIGNED_OUT'); return {}; },
      onAuthStateChange(callback) {
        listeners.add(callback);
        return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
      },
      signUp: unsupported,
      resetPasswordForEmail: unsupported,
      verifyOtp: unsupported,
      setSession: unsupported,
      updateUser: unsupported
    };

    function from() {
      const filters = Object.create(null);
      let selection = '';
      let write = null;
      let insert = false;
      const path = '/api/sync/' + app;
      const query = {
        eq(key, value) { filters[key] = value; return this; },
        select(columns) { selection = columns; return this; },
        update(value) { write = value; return this; },
        insert(value) { write = value; insert = true; return this; },
        async maybeSingle() {
          const active = session;
          if (!active || (filters.user_id || write?.user_id) !== active.user.id) {
            return { error: { message: 'La cuenta cambió durante la sincronización.' } };
          }
          if (!write) {
            const suffix = !selection.includes('payload') && known ? '?revision=' + known.revision : '';
            const result = await request(path + suffix, { token: active.access_token });
            if (active !== session) return { error: { message: 'La cuenta cambió durante la sincronización.' } };
            if (result.error) return result;
            const { revision, payload } = result.data;
            if (!revision) { known = null; return { data: null }; }
            if (payload) known = { revision, payload };
            return { data: { revision, updated_at: rowDate(revision), ...(selection.includes('payload') ? { payload: known?.payload } : {}) } };
          }
          const revision = insert ? 0 : (filters.revision ?? Date.parse(filters.updated_at));
          if (!insert && (!known || known.revision !== revision)) return { data: null };
          const sections = Object.fromEntries(Object.entries(write.payload).filter(([name, value]) =>
            insert || JSON.stringify(known.payload[name]) !== JSON.stringify(value)));
          const remove = insert ? [] : Object.keys(known.payload).filter(name => !Object.hasOwn(write.payload, name));
          if (!Object.keys(sections).length && !remove.length) return { data: { revision, updated_at: rowDate(revision) } };
          const result = await request(path, {
            method: 'POST', type: 'application/json', token: active.access_token,
            body: JSON.stringify({ revision, sections, remove })
          });
          if (result.error?.status === 409) {
            return insert ? { error: { code: '23505', message: result.error.message } } : { data: null };
          }
          if (active !== session) return { error: { message: 'La cuenta cambió durante la sincronización.' } };
          if (result.error) return result;
          known = { revision: result.data.revision, payload: write.payload };
          return { data: { revision: known.revision, updated_at: rowDate(known.revision) } };
        }
      };
      return query;
    }

    const storage = {
      from() {
        function pathFor(value) {
          const [subject, file, ...rest] = String(value).split('/');
          return !rest.length && subject === session?.user.id && /^[a-f0-9]{64}\.(jpeg|png|webp|pdf)$/.test(file)
            ? '/api/attachments/' + file : null;
        }
        return {
          async upload(path, bytes, options) {
            const url = pathFor(path);
            if (!url) return { error: { message: 'Adjunto de otra cuenta.' } };
            return request(url, { method: 'POST', type: options.contentType, body: bytes });
          },
          async download(path) {
            const url = pathFor(path);
            if (!url) return { error: { message: 'Adjunto de otra cuenta.' } };
            return request(url, { binary: true });
          }
        };
      }
    };
    return { auth, from, storage };
  }
  global.IvoryD1 = { createClient };
})(window);
