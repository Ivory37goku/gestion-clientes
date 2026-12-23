(window.GestionClientesModules ||= Object.create(null))["nube"] = function (app) {
  'use strict';

  function canUseCloudData(user) {
    if (!user || !user.id) return false;
    const owner = localStorage.getItem(app.KEY + '_owner');
    if (owner) return owner === user.id;
    localStorage.setItem(app.KEY + '_owner', user.id);
    app.mirrorBridgeStorage();
    return true;
  }

  const accountMismatch = 'Estos datos locales pertenecen a otra cuenta. Vuelve a entrar con la cuenta original o usa otro perfil para la nueva cuenta.';

  function renderSyncConflictsPanel() {
    const conflicts = app.data._meta.syncConflicts || [];
    if (!conflicts.length) return '';
    const titles = { leads: 'lead', clients: 'cliente', works: 'obra', tasks: 'tarea', quotes: 'presupuesto', invoices: 'factura', payments: 'cobro', expenses: 'gasto', events: 'cita', documents: 'documento', team: 'persona' };
    const rows = conflicts.slice(0, 30).map(conflict => {
      const localAction = '<button type="button" class="tiny-btn" data-action="resolve-sync-conflict" data-id="' + app.esc(conflict.id) + '" data-version="local">Conservar este dispositivo</button>';
      const remoteAction = '<button type="button" class="tiny-btn" data-action="resolve-sync-conflict" data-id="' + app.esc(conflict.id) + '" data-version="remote">Conservar nube</button>';
      return '<div class="sync-conflict-item"><div><strong>' + app.esc(titles[conflict.collection] || conflict.collection) + ' · ' + app.esc(conflict.recordId) + '</strong><span>Este dispositivo: ' + app.esc(syncConflictCaption(conflict.localVersion)) + '</span><span>Nube: ' + app.esc(syncConflictCaption(conflict.remoteVersion)) + '</span></div><div class="head-actions">' + localAction + remoteAction + '</div></div>';
    }).join('');
    return '<section class="card sync-conflicts-card"><div class="card-head"><div><h2>Ediciones en conflicto</h2><p>' + conflicts.length + ' registros cambiaron en más de un dispositivo desde la última sincronización. Se guardaron ambas versiones para que elijas.</p></div><button type="button" class="btn btn-sm" data-action="export-sync-conflicts">Descargar versiones</button></div><div class="sync-conflict-list">' + rows + '</div>' + (conflicts.length > 30 ? '<p class="modal-note">Se muestran los primeros 30. Descarga el archivo para revisar el resto.</p>' : '') + '</section>';
  }

  function mergeData(local, remote) {
    const result = app.normalize(local);
    app.COLLECTIONS.forEach(c => {
      const map = new Map();
      (local[c] || []).concat(remote[c] || []).forEach(item => {
        const old = map.get(item.id);
        if (!old || String(item.updatedAt || item.createdAt || '') > String(old.updatedAt || old.createdAt || '')) map.set(item.id, item);
      });
      const deletes = Object.assign({}, (local._meta && local._meta.deleted && local._meta.deleted[c]) || {}, (remote._meta && remote._meta.deleted && remote._meta.deleted[c]) || {});
      result[c] = Array.from(map.values()).filter(item => Number(deletes[item.id] || 0) < new Date(item.updatedAt || item.createdAt || 0).getTime());
      result._meta.deleted[c] = deletes;
    });
    const resolvedConflicts = Object.assign({}, (local._meta && local._meta.resolvedConflicts) || {}, (remote._meta && remote._meta.resolvedConflicts) || {});
    const conflictMap = new Map();
    ((local._meta && local._meta.syncConflicts) || []).concat((remote._meta && remote._meta.syncConflicts) || []).forEach(conflict => {
      if (!conflict || !conflict.id || resolvedConflicts[conflict.id]) return;
      conflictMap.set(conflict.id, conflict);
    });
    result._meta.syncConflicts = Array.from(conflictMap.values());
    result._meta.resolvedConflicts = resolvedConflicts;
    const localUpdated = Number(local._meta && local._meta.companyUpdated || 0);
    const remoteUpdated = Number(remote._meta && remote._meta.companyUpdated || 0);
    result.company = remoteUpdated > localUpdated ? remote.company : local.company;
    result._meta.companyUpdated = Math.max(localUpdated, remoteUpdated);
    return result;
  }

  async function initCloud() {
    const cfg = window.GESTION_CLIENTES_D1_CONFIG || {};
    if (!window.createCloudAuth || !cfg.syncWorkerUrl) {
      app.cloudProblem = 'La conexión de nube no está configurada en esta instalación.';
      updateCloudPill('error');
      return;
    }
    try {
      app.cloudAuth = window.createCloudAuth(cfg.syncWorkerUrl, 'gestion_clientes_d1_session');
      const { data: result } = await app.cloudAuth.getSession();
      app.cloudUser = result && result.session ? result.session.user : null;
      if (app.cloudUser) syncCloud(false);
      updateCloudPill();
    } catch (err) { console.warn('No se pudo iniciar la sincronización.', err); app.cloudProblem = cloudErrorMessage(err); updateCloudPill('error'); }
  }
  function cloudErrorMessage(error) {
    return String(error?.message || 'No se pudo conectar con D1.');
  }

  function updateCloudPill(state) {
    const pill = app.$('#sync-pill');
    if (!pill) return;
    pill.dataset.state = state || (app.cloudUser ? 'ok' : 'local');
    app.$('#sync-label').textContent = state === 'busy' ? 'Sincronizando…' : state === 'error' ? 'Error de sincronización' : app.cloudUser ? 'Nube conectada' : 'Guardado en este dispositivo';
  }
  let cloudRowCache;
  async function requestCloudRow(userId, known, change) {
    const { data, error } = await app.cloudAuth.getSession();
    if (error) throw error;
    if (!data.session && app.cloudUser?.id === userId) {
      app.cloudUser = null;
      throw new Error('La sesión ha caducado. Vuelve a iniciar sesión.');
    }
    if (data.session?.user.id !== userId) throw new Error(accountMismatch);
    const url = new URL(window.GESTION_CLIENTES_D1_CONFIG.syncWorkerUrl);
    if (known) url.searchParams.set('known', known);
    const headers = { Authorization: 'Bearer ' + data.session.access_token };
    if (change) headers['Content-Type'] = 'application/json';
    const response = await fetch(url, {
      method: change ? 'POST' : 'GET', headers, body: change && JSON.stringify(change),
      cache: 'no-store', credentials: 'omit', redirect: 'error'
    });
    if (response.status === 401 && app.cloudUser?.id === userId) {
      await app.cloudAuth.signOut();
      if (app.cloudUser?.id === userId) app.cloudUser = null;
    }
    if (response.status === 409) {
      const error = new Error('La nube cambió durante la sincronización; se volverá a comparar antes de guardar.');
      error.code = 'GC_SYNC_RACE';
      throw error;
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'D1 no pudo sincronizar los datos.');
    return result;
  }

  async function readCloudRow(userId) {
    const cached = cloudRowCache?.userId === userId ? cloudRowCache.row : null;
    const result = await requestCloudRow(userId, cached?.updated_at);
    if (result.unchanged) return { data: cached };
    cloudRowCache = { userId, row: result.data };
    return result;
  }

  async function syncCloud(force) {
    if (!app.cloudAuth || !app.cloudUser || !navigator.onLine) return;
    if (app.cloudBusy) {
      app.cloudSyncPending = true;
      app.cloudSyncPendingForce = app.cloudSyncPendingForce || !!force;
      return;
    }
    app.cloudBusy = true; updateCloudPill('busy');
    const previousData = JSON.stringify(app.data);
    const previousConflictCount = (app.data._meta.syncConflicts || []).length;
    try {
      const user = app.cloudUser;
      if (!canUseCloudData(user)) throw new Error(accountMismatch);
      const result = await readCloudRow(user.id);
      if (app.cloudUser !== user) return;
      let remote = result.data && result.data.payload ? app.normalize(result.data.payload) : null;
      const shouldReplaceRemote = app.replaceCloudOnNextSync || localStorage.getItem(app.KEY + '_replace_cloud_pending') === '1';
      if (remote && !shouldReplaceRemote) {
        let snapshot = null;
        try { snapshot = JSON.parse(localStorage.getItem(app.KEY + '_sync_base') || 'null'); } catch (_) {}
        const conflicts = snapshot ? app.CORE.findSyncConflicts(snapshot, app.data, remote) : app.CORE.findUnbasedConflicts(app.data, remote);
        conflicts.forEach(conflict => {
          const same = (app.data._meta.syncConflicts || []).some(row => row.collection === conflict.collection && row.recordId === conflict.recordId && row.localHash === conflict.localHash && row.remoteHash === conflict.remoteHash);
          if (same) return;
          app.data._meta.syncConflicts.push(Object.assign({ id: app.uid(), detectedAt: app.nowIso() }, conflict));
        });
        app.data = mergeData(app.data, remote);
      }
      const payload = app.clone(app.data);
      await app.prepareCloudAttachments(payload, user);
      if (app.cloudUser !== user) return;
      let saveResult;
      if (!result.data || shouldReplaceRemote || app.CORE.stableStringify(payload) !== app.CORE.stableStringify(result.data.payload)) {
        saveResult = await requestCloudRow(user.id, null, { payload, previous: result.data?.updated_at ?? null });
        if (!saveResult.data) throw new Error('D1 no confirmó la escritura de datos.');
      }
      if (app.cloudUser !== user) return;
      if (saveResult?.data) cloudRowCache = { userId: user.id, row: { payload, updated_at: saveResult.data.updated_at } };
      app.cloudProblem = '';
      app.cloudRaceRetryCount = 0;
      if (shouldReplaceRemote) {
        app.replaceCloudOnNextSync = false;
        try { localStorage.removeItem(app.KEY + '_replace_cloud_pending'); } catch (_) {}
      }
      try {
        localStorage.setItem(app.KEY, JSON.stringify(app.data));
        localStorage.setItem(app.KEY + '_cloud_at', app.nowIso());
        localStorage.setItem(app.KEY + '_sync_base', JSON.stringify(app.CORE.makeSyncSnapshot(payload)));
      } catch (storageError) { console.warn('No se pudo guardar el estado de sincronización local.', storageError); }
      app.mirrorBridgeStorage();
      app.queueReminderRefresh();
      updateCloudPill('ok');
      const currentConflictCount = (app.data._meta.syncConflicts || []).length;
      const addedConflicts = currentConflictCount - previousConflictCount;
      if (addedConflicts > 0) app.toast('Detecté cambios distintos en ' + addedConflicts + ' registro(s). Revisa Ajustes → Datos y nube para elegir qué versión conservar.', 'bad');
      else if (force) app.toast('Sincronización completada.', 'good');
      if (JSON.stringify(app.data) !== previousData) {
        if (app.$('#modal-root').children.length) app.cloudRefreshPending = true;
        else app.render();
      }
    } catch (err) {
      console.error('Error de sincronización:', err);
      const code = String(err && err.code || '').toLowerCase();
      const syncRace = code === 'gc_sync_race';
      if (syncRace && app.cloudRaceRetryCount < 3) {
        app.cloudRaceRetryCount++;
        app.cloudSyncPending = true;
        app.cloudSyncPendingForce = app.cloudSyncPendingForce || !!force;
        app.cloudProblem = 'La nube cambió a la vez que este dispositivo. Estoy comparando ambas versiones antes de guardar.';
        updateCloudPill('busy');
      } else {
        app.cloudRaceRetryCount = 0;
        app.cloudProblem = syncRace ? 'La nube siguió cambiando durante varios intentos. Tus datos locales siguen guardados; pulsa Sincronizar ahora para volver a intentarlo.' : cloudErrorMessage(err);
        updateCloudPill('error');
        if (force) app.toast(app.cloudProblem, 'bad');
      }
      if (app.view === 'settings') {
        if (app.$('#modal-root').children.length) app.cloudRefreshPending = true;
        else app.render();
      }
    } finally {
      app.cloudBusy = false;
      if (app.cloudSyncPending && app.cloudAuth && app.cloudUser && navigator.onLine) {
        const pendingForce = app.cloudSyncPendingForce;
        app.cloudSyncPending = false;
        app.cloudSyncPendingForce = false;
        setTimeout(() => syncCloud(pendingForce), 250);
      }
    }
  }

  function syncConflictCaption(item) {
    if (!item) return 'Registro eliminado en este dispositivo';
    return [item.name || item.company || item.title || item.number || item.description || 'Registro', item.stage || item.status || '', item.updatedAt ? app.dateFmt(String(item.updatedAt).slice(0, 10)) : ''].filter(Boolean).join(' · ');
  }

  function resolveSyncConflict(conflictId, versionName) {
    const conflict = (app.data._meta.syncConflicts || []).find(row => row.id === conflictId);
    if (!conflict || !app.COLLECTIONS.includes(conflict.collection)) return;
    const chosen = conflict[versionName === 'remote' ? 'remoteVersion' : 'localVersion'];
    if (!confirm('Se conservará esta versión de «' + syncConflictCaption(chosen) + '» y se sincronizará en tus dispositivos. ¿Confirmas?')) return;
    const collection = conflict.collection;
    const recordId = String(conflict.recordId);
    const competingTimes = [conflict.localVersion, conflict.remoteVersion].map(row => row && new Date(row.updatedAt || row.createdAt || 0).getTime()).filter(Number.isFinite);
    const resolutionTime = Math.max(Date.now(), ...competingTimes) + 1000;
    if (!app.data._meta.deleted[collection]) app.data._meta.deleted[collection] = {};
    if (chosen) {
      const saved = Object.assign({}, app.clone(chosen), { id: recordId, updatedAt: new Date(resolutionTime).toISOString() });
      const index = app.data[collection].findIndex(row => String(row.id) === recordId);
      if (index >= 0) app.data[collection][index] = saved;
      else app.data[collection].push(saved);
      delete app.data._meta.deleted[collection][recordId];
    } else {
      app.data[collection] = app.data[collection].filter(row => String(row.id) !== recordId);
      app.data._meta.deleted[collection][recordId] = resolutionTime;
    }
    app.data._meta.resolvedConflicts[conflict.id] = new Date(resolutionTime).toISOString();
    app.data._meta.syncConflicts = app.data._meta.syncConflicts.filter(row => row.id !== conflict.id);
    if (app.save()) { app.render(); app.toast('Conflicto resuelto. La versión elegida se sincronizará.', 'good'); }
  }

  async function cloudLogin(form, mode) {
    if (!app.cloudAuth) { app.cloudProblem = 'No está disponible el cliente de nube. Recarga la app y comprueba la conexión.'; app.render(); return app.toast(app.cloudProblem, 'bad'); }
    try {
      const fd = new FormData(form);
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      const passwordInput = form.elements.namedItem('password');
      const codeInput = form.elements.namedItem('code');
      app.cloudEmailDraft = email;
      if (mode === 'send-code') {
        await app.cloudAuth.sendCode(email);
        app.cloudProblem = '';
        updateCloudPill();
        codeInput?.focus();
        app.toast('Código solicitado. Copia el último código del correo y escribe una contraseña nueva.', 'good');
        return;
      }
      const code = String(fd.get('code') || '').replace(/[\s\u200B-\u200D\uFEFF]/g, '').toLowerCase();
      if (mode === 'verify') {
        if (!/^[a-f0-9]{64}$/.test(code)) {
          codeInput?.focus();
          app.toast(code ? 'El código debe tener 64 caracteres. Pega el código completo del último correo.' : 'Pega el código del correo en «Código de verificación».', 'bad');
          return;
        }
        if (password.length < 14 || password.length > 256) {
          passwordInput?.focus();
          app.toast('Escribe una contraseña nueva de entre 14 y 256 caracteres.', 'bad');
          return;
        }
      } else if (!password) {
        passwordInput?.focus();
        app.toast('Escribe tu contraseña para iniciar sesión.', 'bad');
        return;
      }
      const result = mode === 'verify'
        ? await app.cloudAuth.confirmEmail({ email, password, code })
        : await app.cloudAuth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (passwordInput) passwordInput.value = '';
      if (codeInput) codeInput.value = '';
      app.cloudProblem = '';
      app.cloudUser = result.data && result.data.user ? result.data.user : null;
      updateCloudPill();
      await syncCloud(true);
      app.render();
    } catch (err) {
      app.cloudProblem = cloudErrorMessage(err);
      updateCloudPill('error');
      app.toast(app.cloudProblem, 'bad');
    }
  }
  async function cloudLogout() {
    app.cloudUser = null; app.cloudProblem = ''; updateCloudPill(); app.render();
    const result = await app.cloudAuth?.signOut();
    if (result?.error) app.toast('Sesión local cerrada. No se pudo revocar la sesión remota.', 'bad');
    else app.toast('Sesión cerrada. Tus datos locales siguen disponibles.');
  }

  function handleNubeAction(action, target) {
    if (action === 'resolve-sync-conflict') { resolveSyncConflict(target.dataset.id, target.dataset.version); return true; }
    if (action === 'export-sync-conflicts') {
      const content = { app: 'Gestión Clientes', exportedAt: app.nowIso(), conflicts: app.data._meta.syncConflicts || [] };
      app.download('gestion-clientes-conflictos-' + app.today + '.json', JSON.stringify(content, null, 2), 'application/json').then(saved => app.toast(saved ? 'Versiones en conflicto guardadas.' : 'No se guardó el archivo de conflictos.', saved ? 'good' : 'bad'));
      return true;
    }
    if (action === 'cloud-sync') { syncCloud(true); return true; }
    if (action === 'cloud-logout') { cloudLogout(); return true; }
    return false;
  }

  let started = false;
  function startCloudSync() {
    if (started) return;
    started = true;
    const sync = () => { if (app.cloudUser) syncCloud(false); };
    const syncVisible = () => { if (!document.hidden) sync(); };
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', syncVisible);
    setInterval(syncVisible, 60000);
  }

  return {
    startCloudSync,
    handleNubeAction,
    accountMismatch,
    canUseCloudData,
    cloudLogin,
    initCloud,
    renderSyncConflictsPanel,
    syncCloud
  };
};
