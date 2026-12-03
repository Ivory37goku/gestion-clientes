(function () {
  'use strict';
  window.createCloudAuth = function (workerUrl, storageKey) {
    const endpoint = new URL('/api/auth/', workerUrl);

    function getSession() {
      let session = null;
      try {
        session = JSON.parse(localStorage.getItem(storageKey) || 'null');
        if (session?.expires_at <= Date.now() / 1000) {
          localStorage.removeItem(storageKey);
          session = null;
        }
      } catch (_) {
        session = null;
      }
      return { data: { session }, error: null };
    }

    async function request(action, credentials, token) {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      const response = await fetch(new URL(action, endpoint), {
        method: 'POST', headers, body: JSON.stringify(credentials || {})
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo completar el acceso.');
      return result;
    }

    async function signIn(action, credentials) {
      try {
        const { session } = await request(action, credentials);
        localStorage.setItem(storageKey, JSON.stringify(session));
        return { data: { session, user: session.user }, error: null };
      } catch (error) {
        return { data: null, error };
      }
    }

    async function signOut() {
      const { session } = getSession().data;
      localStorage.removeItem(storageKey);
      try {
        if (session) await request('logout', null, session.access_token);
        return { error: null };
      } catch (error) {
        return { error };
      }
    }

    return {
      getSession: async () => getSession(),
      confirmEmail: credentials => signIn('verify', credentials),
      sendCode: email => request('send-code', { email }),
      signInWithPassword: credentials => signIn('login', credentials),
      signOut
    };
  };
}());
