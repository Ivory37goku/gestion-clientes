(window.GestionClientesModules ||= Object.create(null))["nube"] = function (app) {
  'use strict';

  const CLOUD_TABLE = 'gestion_clientes';
  const CLOUD_SETUP_SQL = String.raw`-- Añade la tabla que necesita Gestión Clientes al proyecto Supabase existente.
-- No modifica ni borra la tabla ivory37_sync de Control Laboral.
-- Se puede ejecutar más de una vez sin borrar datos.

create table if not exists public.gestion_clientes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.gestion_clientes
  add column if not exists payload jsonb not null default '{}'::jsonb;
alter table public.gestion_clientes
  add column if not exists updated_at timestamptz not null default now();
alter table public.gestion_clientes enable row level security;

revoke all on table public.gestion_clientes from public, anon, authenticated;
grant select, insert, update on table public.gestion_clientes to authenticated;

drop policy if exists "Users can read their own company data" on public.gestion_clientes;
drop policy if exists "Users can create their own company data" on public.gestion_clientes;
drop policy if exists "Users can update their own company data" on public.gestion_clientes;
drop policy if exists "Users can read their own Gestión Clientes data" on public.gestion_clientes;
drop policy if exists "Users can create their own Gestión Clientes data" on public.gestion_clientes;
drop policy if exists "Users can update their own Gestión Clientes data" on public.gestion_clientes;

create policy "Users can read their own Gestión Clientes data"
  on public.gestion_clientes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own Gestión Clientes data"
  on public.gestion_clientes for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own Gestión Clientes data"
  on public.gestion_clientes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Actualiza la caché de esquema de PostgREST inmediatamente.
notify pgrst, 'reload schema';

-- Enlaces individuales de presupuestos. Solo la función privada administra esta tabla.
create table if not exists public.gestion_clientes_quote_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  quote_id text not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.gestion_clientes_quote_shares enable row level security;
revoke all on table public.gestion_clientes_quote_shares from public, anon, authenticated;
grant select, insert, update, delete on table public.gestion_clientes_quote_shares to service_role;
create index if not exists gestion_clientes_quote_shares_owner_quote_idx
  on public.gestion_clientes_quote_shares (owner_id, quote_id, created_at desc);
notify pgrst, 'reload schema';`;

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
    const cfg = window.GESTION_CLIENTES_SUPABASE_CONFIG || {};
    if (!cfg.d1Url && (!window.supabase || !cfg.url || !cfg.publishableKey)) {
      app.cloudProblem = 'La conexión de nube no está configurada en esta instalación.';
      updateCloudPill('error');
      return;
    }
    try {
      app.supa = cfg.d1Url ? window.IvoryD1.createClient(cfg.d1Url, 'clientes') : window.supabase.createClient(cfg.url, cfg.publishableKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'gestion_clientes_auth_v1' } });
      const { data: result } = await app.supa.auth.getSession();
      app.cloudUser = result && result.session ? result.session.user : null;
      if (app.cloudUser) syncCloud(false);
      updateCloudPill();
    } catch (err) { console.warn('No se pudo iniciar la sincronización.', err); app.cloudProblem = cloudErrorMessage(err); updateCloudPill('error'); }
  }
  function cloudErrorMessage(error) {
    const code = String(error && error.code || '').toLowerCase();
    const message = String(error && error.message || error || '').toLowerCase();
    if (code === 'pgrst205' || code === '42p01' || /could not find the table|relation .* does not exist/.test(message)) {
      return 'Supabase no encuentra public.gestion_clientes. Descarga el SQL de esta app y ejecútalo una vez en el Editor SQL del proyecto; no modifica los datos de Control Laboral.';
    }
    if (/email_not_confirmed|email not confirmed|email confirmation/.test(code + ' ' + message)) {
      return 'Confirma el correo que Supabase envió al crear la cuenta. Después inicia sesión con esos mismos datos.';
    }
    if (/invalid_credentials|invalid login credentials|invalid email or password/.test(code + ' ' + message)) {
      return 'El correo o la contraseña no coinciden. Comprueba que usas la cuenta creada en el móvil y su contraseña de 6 caracteres.';
    }
    if (/weak_password|password.*(too short|at least|minimum)/.test(code + ' ' + message)) {
      return 'Supabase rechazó la contraseña al crear la cuenta. Usa la contraseña de la cuenta existente para iniciar sesión.';
    }
    if (/failed to fetch|network|fetcherror|timeout/.test(code + ' ' + message)) {
      return 'No se pudo conectar con Supabase. Comprueba internet e inténtalo de nuevo.';
    }
    if (/permission denied|row-level security|rls|42501/.test(code + ' ' + message)) {
      return 'Supabase bloqueó el acceso a la tabla. Ejecuta el SQL de configuración para aplicar los permisos privados.';
    }
    return 'No se pudo conectar. ' + String(error && error.message || 'Comprueba el correo, la conexión y la configuración de Supabase.');
  }
  function updateCloudPill(state) {
    const pill = app.$('#sync-pill');
    if (!pill) return;
    pill.dataset.state = state || (app.cloudUser ? 'ok' : 'local');
    app.$('#sync-label').textContent = state === 'busy' ? 'Sincronizando…' : state === 'error' ? 'Error de sincronización' : app.cloudUser ? 'Nube conectada' : 'Guardado en este dispositivo';
  }
  let cloudRowCache;
  async function readCloudRow(userId) {
    if (cloudRowCache?.userId === userId && cloudRowCache.row?.updated_at) {
      const probe = await app.supa.from(CLOUD_TABLE).select('updated_at').eq('user_id', userId).maybeSingle();
      if (probe.error) throw probe.error;
      if (!probe.data) { cloudRowCache = undefined; return { data: null }; }
      if (probe.data.updated_at === cloudRowCache.row.updated_at) return { data: cloudRowCache.row };
    }
    const result = await app.supa.from(CLOUD_TABLE).select('payload,updated_at').eq('user_id', userId).maybeSingle();
    if (result.error) throw result.error;
    cloudRowCache = { userId, row: result.data };
    return result;
  }

  async function syncCloud(force) {
    if (!app.supa || !app.cloudUser || !navigator.onLine) return;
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
      const previousRemoteTime = result.data && Date.parse(result.data.updated_at);
      const remoteUpdatedAt = new Date(Math.max(Date.now(), Number.isFinite(previousRemoteTime) ? previousRemoteTime + 1 : 0)).toISOString();
      let saveResult;
      if (result.data && !shouldReplaceRemote && app.CORE.stableStringify(payload) === app.CORE.stableStringify(result.data.payload)) {
        // The cloud copy already matches the merged local state.
      } else if (result.data) {
        saveResult = await app.supa.from(CLOUD_TABLE).update({ payload, updated_at: remoteUpdatedAt })
          .eq('user_id', user.id).eq('updated_at', result.data.updated_at).select('updated_at').maybeSingle();
        if (saveResult.error) throw saveResult.error;
        if (!saveResult.data) {
          const raceError = new Error('La nube cambió durante la sincronización; se volverá a comparar antes de guardar.');
          raceError.code = 'GC_SYNC_RACE';
          throw raceError;
        }
      } else {
        saveResult = await app.supa.from(CLOUD_TABLE).insert({ user_id: user.id, payload, updated_at: remoteUpdatedAt }).select('updated_at').maybeSingle();
        if (saveResult.error) {
          if (String(saveResult.error.code || '') === '23505') {
            const raceError = new Error('La nube se creó durante la sincronización; se volverá a comparar antes de guardar.');
            raceError.code = 'GC_SYNC_RACE';
            throw raceError;
          }
          throw saveResult.error;
        }
        if (!saveResult.data) throw new Error('Supabase no confirmó la escritura de datos.');
      }
      if (app.cloudUser !== user) return;
      if (saveResult?.data) cloudRowCache = { userId: user.id, row: { payload, updated_at: saveResult.data.updated_at } };
      app.cloudProblem = '';
      app.cloudSetupRequired = false;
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
        app.cloudSetupRequired = code === 'pgrst205' || code === '42p01' || /could not find the table|relation .* does not exist/i.test(String(err && err.message || ''));
        updateCloudPill('error');
        if (force) app.toast(app.cloudProblem, 'bad');
      }
      if (app.view === 'settings') {
        if (app.$('#modal-root').children.length) app.cloudRefreshPending = true;
        else app.render();
      }
    } finally {
      app.cloudBusy = false;
      if (app.cloudSyncPending && app.supa && app.cloudUser && navigator.onLine) {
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
    if (!app.supa) { app.cloudProblem = 'No está disponible el cliente de nube. Recarga la app y comprueba la conexión.'; app.render(); return app.toast(app.cloudProblem, 'bad'); }
    try {
      const fd = new FormData(form);
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      const passwordInput = form.elements.namedItem('password');
      if (passwordInput) passwordInput.value = '';
      app.cloudEmailDraft = email;
      const result = mode === 'signup'
        ? await app.supa.auth.signUp({ email, password })
        : await app.supa.auth.signInWithPassword({ email, password });
      if (result.error) {
        app.cloudProblem = cloudErrorMessage(result.error);
        app.render();
        return app.toast(app.cloudProblem, 'bad');
      }
      if (!result.data.session && mode === 'signup') {
        app.cloudUser = null;
        app.cloudProblem = 'Cuenta creada. Confirma el correo que Supabase envió antes de iniciar sesión.';
        updateCloudPill();
        app.render();
        return app.toast(app.cloudProblem, 'good');
      }
      if (!result.data.session) {
        app.cloudUser = null;
        app.cloudProblem = 'Supabase no devolvió una sesión. Confirma el correo de la cuenta y vuelve a intentarlo.';
        app.render();
        return app.toast(app.cloudProblem, 'bad');
      }
      app.cloudProblem = '';
      app.cloudUser = result.data && result.data.user ? result.data.user : null;
      updateCloudPill();
      await syncCloud(true);
      app.render();
    } catch (err) { app.cloudProblem = cloudErrorMessage(err); app.render(); app.toast(app.cloudProblem, 'bad'); }
  }
  async function cloudLogout() {
    if (app.supa) {
      const result = await app.supa.auth.signOut({ scope: 'local' });
      if (result.error) return app.toast(cloudErrorMessage(result.error), 'bad');
    }
    app.cloudUser = null; app.cloudProblem = ''; updateCloudPill(); app.render(); app.toast('Sesión cerrada. Tus datos locales siguen disponibles.');
  }

  function handleNubeAction(action, target) {
    if (action === 'resolve-sync-conflict') { resolveSyncConflict(target.dataset.id, target.dataset.version); return true; }
    if (action === 'export-sync-conflicts') {
      const content = { app: 'Gestión Clientes', exportedAt: app.nowIso(), conflicts: app.data._meta.syncConflicts || [] };
      app.download('gestion-clientes-conflictos-' + app.today + '.json', JSON.stringify(content, null, 2), 'application/json').then(saved => app.toast(saved ? 'Versiones en conflicto guardadas.' : 'No se guardó el archivo de conflictos.', saved ? 'good' : 'bad'));
      return true;
    }
    if (action === 'cloud-setup') { app.download('gestion-clientes-supabase-setup.sql', CLOUD_SETUP_SQL, 'text/plain;charset=utf-8').then(saved => app.toast(saved ? 'SQL de Gestión Clientes guardado. Revísalo antes de ejecutarlo.' : 'No se guardó el archivo SQL.', saved ? 'good' : 'bad')); return true; }
    if (action === 'cloud-sync') { syncCloud(true); return true; }
    if (action === 'cloud-logout') { cloudLogout(); return true; }
    return false;
  }

  return {
    handleNubeAction,
    accountMismatch,
    canUseCloudData,
    cloudLogin,
    initCloud,
    renderSyncConflictsPanel,
    syncCloud
  };
};
