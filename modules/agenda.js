(window.GestionClientesModules ||= Object.create(null))["agenda"] = function (app) {
  'use strict';

  function isTaskOpen(task) { return !['Hecha', 'Cancelada'].includes(task && task.status); }
  function taskStatusButton(id, status) {
    const reopen = ['Hecha', 'Cancelada'].includes(status);
    return '<button type="button" class="btn btn-sm" data-action="toggle-task" data-id="' + app.esc(id) +
      '" data-status="' + (reopen ? 'Pendiente' : 'Hecha') + '">' + (reopen ? 'Reabrir tarea' : 'Marcar como hecha') + '</button>';
  }

  function isEventOpen(event) { return !['Realizada', 'Cancelada'].includes(event.status); }

  function nextWorkflowAction(type, item) {
    if (type === 'event') return isEventOpen(item) ? 'Marcar como realizada' : 'Reabrir cita';
    if (type === 'work') {
      if (['Pendiente', 'Planificada'].includes(item.status)) return 'Iniciar instalación';
      if (item.status === 'Pausada') return 'Reanudar instalación';
      if (item.status === 'En curso') return 'Marcar instalación terminada';
    }
    if (type === 'invoice' && item.status === 'Borrador') return 'Emitir factura';
    if (type === 'quote' && item.status === 'Borrador') return 'Marcar como enviado';
    if (type === 'quote' && item.status === 'Enviada') return 'Marcar como aceptado';
    if (type === 'lead' && item.nextDate && !['Ganado', 'Perdido'].includes(item.stage)) return 'Marcar seguimiento hecho';
    return '';
  }

  function workflowButton(type, item) {
    const label = nextWorkflowAction(type, item);
    return label ? '<button type="button" class="btn btn-sm" data-action="advance-workflow" data-type="' + app.esc(type) +
      '" data-id="' + app.esc(item.id) + '" data-step="' + app.esc(label) + '">' + app.esc(label) + '</button>' : '';
  }

  function renderMyDay() {
    const day = app.myDayDate || app.today;
    const dayEnd = app.dateKey(new Date(new Date(day + 'T12:00:00').getTime() + 7 * 86400000));
    const tasks = app.data.tasks.filter(t => isTaskOpen(t) && t.due && t.due <= day).sort((a, b) => a.due.localeCompare(b.due));
    const events = app.data.events.filter(e => isEventOpen(e) && e.date === day).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    const leads = app.data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage) && l.nextDate && l.nextDate <= day).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
    const upcoming = app.data.tasks.filter(t => isTaskOpen(t) && t.due > day && t.due <= dayEnd).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6);
    const items = tasks.map(t => ({ type: 'task', id: t.id, time: t.due, when: app.dateFmt(t.due), title: t.title, detail: (t.due < day ? 'Vencida' : 'Para esta fecha') + ' · ' + (app.workName(t.workId) || app.selected(app.data.clients, t.clientId) || 'Sin obra asignada'), status: t.status }))
      .concat(events.map(e => ({ type: 'event', id: e.id, time: e.date + (e.time || '23:59'), when: e.time || 'Todo el día', title: e.title, detail: [e.kind, app.workName(e.workId) || app.selected(app.data.clients, e.clientId), e.island].filter(Boolean).join(' · '), status: e.kind || 'Cita', action: workflowButton('event', e) })))
      .concat(leads.map(l => ({ type: 'lead', id: l.id, time: l.nextDate, when: app.dateFmt(l.nextDate), title: l.name || l.company || 'Seguimiento comercial', detail: 'Seguimiento ' + (l.nextDate < day ? 'atrasado' : 'pendiente') + (l.company && l.name ? ' · ' + l.company : '') + (l.island ? ' · ' + l.island : ''), status: l.stage, action: workflowButton('lead', l) })))
      .sort((a, b) => String(a.time).localeCompare(String(b.time)));
    const postpone = id => '<button type="button" class="btn btn-sm" data-action="postpone-task" data-id="' + app.esc(id) + '">Aplazar un día</button>';
    const todayContent = items.length ? '<div class="list">' + items.map(x => app.row(x.title, x.detail, x.status, '<span class="row-date">' + app.esc(x.when) + '</span>' + (x.type === 'task' ? taskStatusButton(x.id, x.status) + postpone(x.id) : x.action || ''), '', x.id, x.type)).join('') + '</div>' : '<div class="day-clear"><strong>Sin asuntos para esta fecha</strong><p>Elige otro día o programa una tarea, visita o seguimiento.</p>' + app.newBtn('task', 'Crear tarea') + '</div>';
    const upcomingContent = upcoming.length ? '<div class="list">' + upcoming.map(t => app.row(t.title, app.workName(t.workId) || app.selected(app.data.clients, t.clientId) || 'Sin obra asignada', t.status, '<span class="row-date">' + app.esc(app.dateFmt(t.due)) + '</span>' + taskStatusButton(t.id, t.status), '', t.id, 'task')).join('') + '</div>' : '<div class="activity-empty"><strong>Sin tareas para los próximos siete días</strong><p>Cuando añadas fechas límite, las verás aquí.</p></div>';
    const completed = [['task', app.data.tasks.filter(t => t.status === 'Hecha')], ['event', app.data.events.filter(e => e.status === 'Realizada')]]
      .flatMap(([type, records]) => records.filter(record => (record.completedAt ? app.dateKey(new Date(record.completedAt)) : record.date || record.due) === day)
        .map(record => app.row(record.title, type === 'event' ? 'Cita' : 'Tarea', record.status,
          type === 'event' ? workflowButton(type, record) : taskStatusButton(record.id, record.status), '', record.id, type)));
    const completedCard = completed.length ? app.card('Completadas', '<div class="list">' + completed.join('') + '</div>') : '';
    const dayTitle = new Date(day + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const dateControls = '<div class="day-date-controls"><button class="btn btn-sm" data-action="myday-shift" data-delta="-1" aria-label="Día anterior">←</button><button class="btn btn-sm" data-action="myday-today">Hoy</button><strong>' + app.esc(dayTitle) + '</strong><button class="btn btn-sm" data-action="myday-shift" data-delta="1" aria-label="Día siguiente">→</button></div>';
    const reminders = app.CORE.reminderItems(app.data, app.outstanding);
    const extraItems = reminders.filter(item => ['quote', 'work', 'invoice'].includes(item.type));
    const remindersToday = app.CORE.remindersForDay(extraItems, day);
    const remindersNext = extraItems.filter(item => item.date > day && item.date <= dayEnd);
    const reminderRows = [...remindersToday, ...remindersNext].map(item => app.row(item.title, item.label, '',
      '<span class="row-date">' + app.esc(app.dateFmt(item.date)) + '</span>' +
      (item.type === 'invoice' ? app.btn('Registrar cobro', 'payment', 'btn-sm', ' data-id="' + app.esc(item.id) + '"')
        : workflowButton(item.type, app.data[app.TYPE_COLLECTION[item.type]].find(record => record.id === item.id))), '', item.id, item.type)).join('');
    const deadlines = reminderRows ? app.card('Presupuestos, instalaciones y cobros', '<div class="list">' + reminderRows + '</div>', 'Pendientes y próximos siete días') : '';
    return app.header('ORGANIZACIÓN PERSONAL', 'Mi día', 'Consulta lo urgente, planifica la semana y cambia de fecha para preparar el trabajo.', app.newBtn('task', 'Nueva tarea')) + dateControls + renderReminderSettings() + deadlines + app.renderCallQueue(leads) +
      '<div class="kpis">' + app.kpi('Asuntos pendientes', items.length, app.plural(tasks.filter(t => t.due < day).length, 'tarea vencida', 'tareas vencidas') + ' a esta fecha', '◉') + app.kpi('Citas', events.length, 'para el día seleccionado', '◷') + app.kpi('Seguimientos', leads.length, 'oportunidades pendientes', '✳') + app.kpi('Tareas próximos 7 días', upcoming.length, 'desde la fecha elegida', '☷') + '</div>' +
      '<div class="grid-2 day-grid">' + app.card('Pendientes · ' + app.dateFmt(day, { weekday: 'long', day: 'numeric', month: 'long' }), todayContent, items.length ? 'Ordenado por fecha y hora' : 'Sin pendientes') + app.card('Próximos siete días', upcomingContent, 'Planifica con margen', '<button class="text-link" data-view="agenda">Abrir agenda →</button>') + '</div>' + completedCard;
  }

  function renderVisits() {
    let visits = app.data.events.filter(e => e.kind === 'Visita de obra');
    if (app.searchText) visits = visits.filter(e => app.normalizeSearchText(JSON.stringify(e) + ' ' + app.workName(e.workId) + ' ' + app.clientName(e.clientId) + ' ' + app.teamName(e.owner)).includes(app.normalizeSearchText(app.searchText)));
    if (app.islandFilter !== 'all') visits = visits.filter(e => {
      const work = app.data.works.find(item => item.id === e.workId);
      const client = app.data.clients.find(item => item.id === e.clientId) || (work && app.data.clients.find(item => item.id === work.clientId));
      return (e.island || (work && work.island) || (client && client.island) || '') === app.islandFilter;
    });
    visits.sort((a, b) => String(a.date + (a.time || '')).localeCompare(String(b.date + (b.time || ''))));
    const list = visits.length ? '<div class="list">' + visits.map(e => {
      const work = app.data.works.find(item => item.id === e.workId);
      const client = app.data.clients.find(item => item.id === e.clientId) || (work && app.data.clients.find(item => item.id === work.clientId));
      const island = e.island || (work && work.island) || (client && client.island) || '';
      const address = app.siteAddress(e, work, client);
      const coords = app.siteCoordinates(e) || app.siteCoordinates(work) || app.siteCoordinates(client);
      const mapRecord = coords ? { latitude: coords[0], longitude: coords[1] } : null;
      const message = 'Hola ' + (client && (client.name || client.company) || 'buenos días') + ', te confirmo la visita ' + (e.title ? '«' + e.title + '» ' : '') + 'para ' + app.dateFmt(e.date) + (e.time ? ' a las ' + e.time : '') + (address ? ' en ' + address : '') + '. · ' + (app.data.company.name || 'Tu empresa');
      const arrival = app.whatsappUrl(client && client.phone, message);
      const actions = (address || coords ? '<a class="btn btn-sm" href="' + app.esc(app.directionsUrl(mapRecord, address, island)) + '" target="_blank" rel="noopener">↗ Ruta</a>' : '') + '<a class="btn btn-sm" href="' + app.esc(app.grafcanViewerUrl(mapRecord, island)) + '" target="_blank" rel="noopener">GRAFCAN</a>' + (arrival ? '<a class="btn btn-sm" href="' + app.esc(arrival) + '" target="_blank" rel="noopener">Avisar</a>' : '') + '<button type="button" class="tiny-btn" data-action="edit" data-type="event" data-id="' + app.esc(e.id) + '">Editar</button>';
      return '<div class="row-item visit-row"><span class="visit-date"><b>' + app.esc(app.dateFmt(e.date, { day: '2-digit' })) + '</b><small>' + app.esc(app.dateFmt(e.date, { month: 'short' })) + '</small></span><div class="row-main" data-action="detail" data-type="event" data-id="' + app.esc(e.id) + '"><div class="row-title">' + app.esc(e.title) + app.badge(!isEventOpen(e) ? e.status : e.date < app.today ? 'Pendiente de confirmar' : e.date === app.today ? 'Hoy' : 'Programada') + '</div><div class="row-sub">' + app.esc([e.time, app.workName(e.workId), client && (client.company || client.name), address, island, e.owner ? app.teamName(e.owner) : ''].filter(Boolean).join(' · ') || 'Sin obra ni cliente asociados') + '</div></div><div class="row-end row-quick-actions">' + actions + workflowButton('event', e) + '</div></div>';
    }).join('') + '</div>' : app.empty(app.searchText || app.islandFilter !== 'all' ? 'No hay visitas con estos filtros' : 'Aún no hay visitas programadas', app.searchText || app.islandFilter !== 'all' ? 'Cambia la búsqueda o selecciona otra isla.' : 'Añade una visita desde aquí y se vinculará a la agenda, el cliente y la obra.', 'event', 'Programar visita', ' data-kind="Visita de obra"');
    const toolbar = '<div class="toolbar"><div class="search"><input id="search-input" type="search" value="' + app.esc(app.searchText) + '" placeholder="Buscar visita, cliente u obra…" aria-label="Buscar visitas"></div><select id="island-filter" aria-label="Filtrar por isla">' + app.islandOptions(app.islandFilter) + '</select><span class="muted small">' + visits.length + (visits.length === 1 ? ' visita' : ' visitas') + '</span></div>';
    const next = visits.filter(e => isEventOpen(e) && e.date >= app.today).length;
    return app.header('TRABAJO EN CAMPO', 'Visitas', 'Planifica visitas de obra y consulta rápidamente a quién y dónde tienes que ir.', app.newBtn('event', 'Programar visita', ' data-kind="Visita de obra"')) +
      '<div class="kpis">' + app.kpi('Visitas próximas', next, 'incluye las de hoy', '⌖') + app.kpi('Obras activas', app.data.works.filter(w => w.status === 'En curso').length, 'con planificación en curso', '▦') + app.kpi('Equipo disponible', app.data.team.filter(p => p.active !== false).length, 'responsables registrados', '♧') + app.kpi('Clientes', app.data.clients.length, 'contactos en cartera', '♙') + '</div>' + app.card('Agenda de visitas', toolbar + list, 'Cada visita queda guardada también en la agenda general');
  }

  function renderTaskCategory(page) {
    const config = {
      incidents: { category: 'Incidencia', title: 'Incidencias', eyebrow: 'ATENCIÓN AL CLIENTE', description: 'Registra avisos, garantías y problemas pendientes de resolver.', singular: 'incidencia' },
      maintenance: { category: 'Mantenimiento', title: 'Mantenimiento', eyebrow: 'POSTVENTA', description: 'Organiza revisiones preventivas y trabajos de mantenimiento.', singular: 'mantenimiento' },
      checklists: { category: 'Checklist', title: 'Checklists', eyebrow: 'CONTROL DE CALIDAD', description: 'Prepara listas de comprobación para que ninguna entrega se quede a medias.', singular: 'checklist' }
    }[page];
    const tasks = app.data.tasks.filter(t => t.category === config.category).filter(t => !app.searchText || app.normalizeSearchText(JSON.stringify(t)).includes(app.normalizeSearchText(app.searchText))).slice().sort((a, b) => Number(!isTaskOpen(a)) - Number(!isTaskOpen(b)) || (a.due || '9999').localeCompare(b.due || '9999'));
    const actions = app.newBtn('task', 'Nueva ' + config.singular, ' data-category="' + app.esc(config.category) + '"');
    const toolbar = '<div class="toolbar"><div class="search"><input id="search-input" type="search" value="' + app.esc(app.searchText) + '" placeholder="Buscar ' + config.title.toLocaleLowerCase('es') + '…" aria-label="Buscar ' + config.title + '"></div><span class="muted small">' + tasks.length + (tasks.length === 1 ? ' registro' : ' registros') + '</span></div>';
    const content = tasks.length ? '<div class="list">' + tasks.map(t => app.renderListRow('tasks', t)).join('') + '</div>' : app.empty(app.searchText ? 'No se encontraron resultados' : 'Todavía no hay ' + config.title.toLocaleLowerCase('es'), app.searchText ? 'Prueba con otra búsqueda.' : 'Crea el primero para organizar el seguimiento.', 'task', 'Crear ' + config.singular, ' data-category="' + app.esc(config.category) + '"');
    return app.header(config.eyebrow, config.title, config.description, actions) + '<section class="card">' + toolbar + content + '</section>';
  }

  function renderAgenda() {
    const start = app.agendaMonth + '-01';
    const end = app.CORE.monthEndKey(app.agendaMonth);
    const events = app.data.events.filter(e => e.date >= start && e.date <= end).map(e => Object.assign({ _kind: 'event' }, e));
    const tasks = app.data.tasks.filter(t => isTaskOpen(t) && t.due >= start && t.due <= end).map(t => Object.assign({ _kind: 'task', date: t.due, title: t.title, owner: t.owner, linkId: t.id }));
    const leads = app.data.leads.filter(l => l.nextDate && l.nextDate >= start && l.nextDate <= end && !['Ganado', 'Perdido'].includes(l.stage)).map(l => ({ id: l.id, _kind: 'lead', date: l.nextDate, title: 'Seguimiento · ' + (l.company || l.name), notes: l.phone || l.email }));
    const all = events.concat(tasks, leads).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const groups = new Map();
    all.forEach(x => { if (!groups.has(x.date)) groups.set(x.date, []); groups.get(x.date).push(x); });
    const body = groups.size ? Array.from(groups, ([date, items]) => '<div class="agenda-date"><div class="date-block"><b>' + app.dateFmt(date, { day: '2-digit' }) + '</b><small>' + app.esc(app.dateFmt(date, { weekday: 'short' })) + '</small></div><div class="timeline">' + items.map(x => '<div class="timeline-entry"><div><strong>' + app.esc(x.title) + '</strong> ' + app.badge(x._kind === 'task' ? 'Tarea' : x._kind === 'lead' ? 'Lead' : (x.status === 'Realizada' || x.status === 'Cancelada' ? x.status : x.kind || 'Evento')) + '<div><span>' + app.esc((x.time ? x.time + ' · ' : '') + (app.workName(x.workId) || app.selected(app.data.clients, x.clientId) || x.notes || '')) + '</span></div></div><button class="tiny-btn" data-action="detail" data-type="' + x._kind + '" data-id="' + app.esc(x.id || x.linkId) + '">Abrir</button>' + (x._kind === 'task' ? taskStatusButton(x.linkId) : x._kind === 'event' ? workflowButton('event', x) : '') + '</div>').join('') + '</div></div>').join('') : app.empty('Agenda despejada', 'Añade una cita o programa un seguimiento y aparecerá aquí.', 'event', 'Crear cita');
    const monthLabel = app.monthFmt(app.agendaMonth);
    return app.header('PLANIFICACIÓN', 'Agenda', 'Citas, fechas de entrega, tareas y seguimientos comerciales.', app.newBtn('event', 'Nueva cita')) +
      '<section class="card"><div class="card-head"><div><h2>' + app.esc(monthLabel) + '</h2><p>Vista mensual de los próximos pasos</p></div><div class="head-actions"><button class="btn btn-sm" data-action="month-shift" data-delta="-1">←</button><button class="btn btn-sm" data-action="month-today">Hoy</button><button class="btn btn-sm" data-action="month-shift" data-delta="1">→</button></div></div>' + body + '</section>';
  }
  function upcomingCount() { return app.data.events.filter(e => isEventOpen(e) && e.date >= app.today).length + app.data.tasks.filter(t => isTaskOpen(t) && t.due === app.today).length; }

  function applyWorkflowAction(target) {
    const { type, id, step } = target.dataset;
    const collection = app.TYPE_COLLECTION[type];
    const record = collection && app.data[collection].find(item => item.id === id);
    if (!record || step !== nextWorkflowAction(type, record)) return;
    if (type === 'quote' && record.status === 'Borrador' && !app.confirmQuoteReview(record)) return;
    if (type === 'invoice') {
      app.openForm('invoice', id, { status: 'Emitida', date: app.today });
      return;
    }
    const keepDetail = Boolean(target.closest('#modal-root'));
    const time = app.nowIso();
    if (!app.commitChange(() => {
      if (type === 'event') {
        record.status = isEventOpen(record) ? 'Realizada' : 'Pendiente';
        record.completedAt = record.status === 'Realizada' ? time : '';
      }
      if (type === 'work') {
        record.status = record.status === 'En curso' ? 'Terminada' : 'En curso';
        if (record.status === 'Terminada') record.progress = 100;
      }
      if (type === 'lead') {
        record.nextDate = '';
        record.lastFollowupAt = time;
        if (record.stage === 'Nuevo') {
          record.stage = 'Contactado';
          if (!record.probability || +record.probability === app.defaultProbability('Nuevo')) record.probability = app.defaultProbability('Contactado');
        }
      }
      if (type === 'quote') {
        const previous = app.clone(record);
        record.status = record.status === 'Borrador' ? 'Enviada' : 'Aceptada';
        app.syncQuoteRelatedData(record, previous, time);
      }
      record.updatedAt = time;
    })) return;
    app.render();
    if (keepDetail) app.renderDetail(type, id);
    app.toast(type === 'lead' ? 'Seguimiento marcado como hecho.' : 'Estado actualizado: ' + record.status + '.', 'good');
  }

  const reminderKey = app.KEY + '_reminders';
  const deliveryKey = reminderKey + '_shown';
  let reminderSettings = { enabled: false, time: '09:00' };
  try {
    const saved = JSON.parse(localStorage.getItem(reminderKey));
    if (saved && /^([01]\d|2[0-3]):[0-5]\d$/.test(saved.time)) reminderSettings = { enabled: saved.enabled === true, time: saved.time };
  } catch (_) { /* Use device defaults. */ }
  let reminderTimer;
  let previousNativePlan;
  let checkingReminders = false;
  function persistReminderSettings() {
    try { localStorage.setItem(reminderKey, JSON.stringify(reminderSettings)); }
    catch (_) { app.toast('El navegador no pudo guardar las preferencias de avisos.', 'bad'); }
  }
  function reminderPermission() {
    if (window.AndroidBridge?.getNotificationState) return window.AndroidBridge.getNotificationState() === 'Activados';
    return Boolean(window.GestionClientesDesktopBridge?.showReminder) || window.Notification?.permission === 'granted';
  }
  function renderReminderSettings() {
    const native = typeof window.AndroidBridge?.syncReminderPlan === 'function';
    const active = reminderSettings.enabled && reminderPermission();
    const status = active ? 'Avisos activados en este dispositivo.' : reminderSettings.enabled
      ? 'Permite las notificaciones en los ajustes del dispositivo o navegador.' : 'Avisos desactivados en este dispositivo.';
    return '<section class="card reminder-settings"><div><h2>Recordatorios</h2><p data-reminder-status role="status">' + status + '</p><small class="muted">' +
      (native ? 'Android avisa con la app cerrada para lo ya programado. El ahorro de batería puede retrasar los avisos.'
        : 'Los avisos se muestran mientras Gestión Clientes esté abierta.') +
      '</small></div><div class="location-actions"><label for="reminder-time">Resumen diario <input type="time" id="reminder-time" value="' + app.esc(reminderSettings.time) +
      '"></label><button type="button" class="btn btn-primary btn-sm" data-action="toggle-reminders">' +
      (active ? 'Desactivar avisos' : 'Activar avisos') + '</button></div></section>';
  }
  function refreshReminderSettings() {
    const settings = app.$('.reminder-settings');
    if (settings) settings.outerHTML = renderReminderSettings();
  }
  async function toggleReminders() {
    if (reminderSettings.enabled && reminderPermission()) reminderSettings.enabled = false;
    else {
      reminderSettings.enabled = true;
      if (window.AndroidBridge?.requestNotifications && !reminderPermission()) window.AndroidBridge.requestNotifications();
      else if (!reminderPermission() && window.Notification?.requestPermission) {
        try { await Notification.requestPermission(); } catch (_) { /* Permission UI may be unavailable. */ }
      }
    }
    persistReminderSettings();
    refreshReminderSettings();
    queueReminderRefresh();
  }
  function queueReminderRefresh() {
    clearTimeout(reminderTimer);
    reminderTimer = setTimeout(() => { void refreshReminders(); }, 120);
  }
  async function refreshReminders() {
    if (checkingReminders) return;
    const native = window.AndroidBridge;
    const now = new Date();
    const active = reminderSettings.enabled && reminderPermission() && !app.storageRecoveryRequired;
    const plan = active ? app.CORE.reminderPlan(app.CORE.reminderItems(app.data, app.outstanding), now, reminderSettings.time) : [];
    if (typeof native?.syncReminderPlan === 'function') {
      const serialized = JSON.stringify(plan);
      if (serialized !== previousNativePlan && native.syncReminderPlan(serialized)) previousNativePlan = serialized;
      return;
    }
    if (!active) return;
    checkingReminders = true;
    try {
      let shown = {};
      try { shown = JSON.parse(localStorage.getItem(deliveryKey)) || {}; } catch (_) { /* Continue without persisted delivery state. */ }
      for (const [key, when] of Object.entries(shown)) if (+now - when > 35 * 86400000) delete shown[key];
      const due = plan.filter(item => item.at <= +now && item.until > +now && !shown[item.key]);
      if (!due.length) return;
      const title = due.length === 1 ? due[0].title : 'Gestión Clientes · ' + due.length + ' avisos';
      const body = due.map(item => item.body).join(' · ').slice(0, 360);
      if (native?.showNotification) native.showNotification(title, body);
      else if (window.GestionClientesDesktopBridge?.showReminder) {
        if (!await window.GestionClientesDesktopBridge.showReminder(title, body)) return;
      } else {
        const registration = await navigator.serviceWorker?.getRegistration();
        if (registration) await registration.showNotification(title, { body, tag: due[0].key, icon: './icon-192.png' });
        else {
          const notice = new Notification(title, { body, tag: due[0].key });
          notice.onclick = () => { window.focus(); window.__gcOpenReminders(); };
        }
      }
      due.forEach(item => { shown[item.key] = +now; });
      localStorage.setItem(deliveryKey, JSON.stringify(shown));
    } catch (error) { console.warn('Avisos de Gestión Clientes:', error); }
    finally { checkingReminders = false; }
  }
  function reminderHeartbeat() {
    const date = app.dateKey();
    if (date !== app.today) {
      if (app.myDayDate === app.today) app.myDayDate = date;
      app.today = date;
      if (!app.$('#modal-root').children.length) app.render();
    }
    queueReminderRefresh();
  }
  window.__gcOpenReminders = () => { app.setView('myday'); return true; };

  function handleAgendaAction(action, target) {
    if (action === 'advance-workflow') { applyWorkflowAction(target); return true; }
    if (action === 'postpone-task') {
      const task = app.data.tasks.find(row => row.id === target.dataset.id);
      if (!task || !isTaskOpen(task)) return true;
      const date = new Date([app.today, app.myDayDate || app.today, task.due || app.today].sort().at(-1) + 'T12:00:00');
      date.setDate(date.getDate() + 1);
      if (app.commitChange(() => { task.due = app.dateKey(date); task.updatedAt = app.nowIso(); })) {
        app.render();
        app.toast('Tarea aplazada al ' + app.dateFmt(task.due) + '.', 'good');
      }
      return true;
    }
    if (action === 'toggle-task') {
      const t = app.data.tasks.find(x => x.id === target.dataset.id);
      const status = target.dataset.status;
      if (!t || !['Hecha', 'Pendiente'].includes(status) || isTaskOpen(t) === (status === 'Pendiente')) return true;
      const inDetail = Boolean(target.closest('#modal-root'));
      if (app.commitChange(() => { t.status = status; t.updatedAt = app.nowIso(); t.completedAt = status === 'Hecha' ? t.updatedAt : ''; })) {
        app.render();
        if (inDetail) app.renderDetail('task', t.id);
        app.toast(status === 'Hecha' ? 'Tarea marcada como hecha.' : 'Tarea reabierta.', 'good');
      }
      return true;
    }
    if (action === 'myday-shift') { app.callQueueIndex = 0; const d = new Date((app.myDayDate || app.today) + 'T12:00:00'); d.setDate(d.getDate() + Number(target.dataset.delta || 0)); app.myDayDate = app.dateKey(d); app.render(); return true; }
    if (action === 'toggle-reminders') { void toggleReminders(); return true; }
    if (action === 'myday-today') { app.callQueueIndex = 0; app.myDayDate = app.today; app.render(); return true; }
    if (action === 'month-shift') { const d = new Date(app.agendaMonth + '-01T12:00:00'); d.setMonth(d.getMonth() + Number(target.dataset.delta || 0)); app.agendaMonth = app.dateKey(d).slice(0, 7); app.render(); return true; }
    if (action === 'month-today') { app.agendaMonth = app.today.slice(0, 7); app.render(); return true; }
    return false;
  }

  return {
    handleAgendaAction,
    isEventOpen,
    isTaskOpen,
    persistReminderSettings,
    queueReminderRefresh,
    refreshReminderSettings,
    reminderHeartbeat,
    reminderSettings,
    renderAgenda,
    renderMyDay,
    renderTaskCategory,
    renderVisits,
    taskStatusButton,
    upcomingCount,
    workflowButton
  };
};
