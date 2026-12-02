(window.GestionClientesModules ||= Object.create(null))["clientes-obras"] = function (app) {
  'use strict';

  function quickAction(label, type, context, description) {
    const item = context.item;
    const contextType = context.type;
    const clientId = contextType === 'client' ? item.id : (item.clientId || '');
    const workId = contextType === 'work' ? item.id : (item.workId || '');
    const leadId = contextType === 'lead' ? item.id : '';
    const icons = { work: '▦', quote: '▤', task: '☷', event: '◷', expense: '€', document: '↗' };
    return '<button type="button" class="quick-action" data-action="quick-new" data-type="' + type + '" data-client-id="' + app.esc(clientId) + '" data-work-id="' + app.esc(workId) + '" data-lead-id="' + app.esc(leadId) + '"><span class="quick-action-icon">' + (icons[type] || '＋') + '</span><span class="quick-action-copy"><strong>' + app.esc(label) + '</strong><small>' + app.esc(description) + '</small></span><span class="quick-action-arrow">＋</span></button>';
  }

  function workQuickActions(work) {
    const client = app.data.clients.find(record => record.id === work.clientId);
    const address = app.siteAddress(work, null, client);
    const island = app.siteIsland(work, null, client);
    const coords = app.siteCoordinates(work) || app.siteCoordinates(client);
    const mapRecord = coords ? { latitude: coords[0], longitude: coords[1] } : null;
    const arrival = app.whatsappUrl(client && client.phone, app.clientArrivalMessage(client, work, address));
    return (address || coords ? '<a class="btn btn-sm" href="' + app.esc(app.directionsUrl(mapRecord, address, island)) + '" target="_blank" rel="noopener">↗ Ruta</a>' : '') + '<a class="btn btn-sm" href="' + app.esc(app.grafcanViewerUrl(mapRecord, island)) + '" target="_blank" rel="noopener">GRAFCAN</a>' + (arrival ? '<a class="btn btn-sm" href="' + app.esc(arrival) + '" target="_blank" rel="noopener">Avisar</a>' : '');
  }

  function flowSteps(labels, complete, active) {
    return '<div class="flow-steps flow-steps-' + labels.length + '">' + labels.map((label, index) => '<div class="flow-step ' + (complete(index) ? 'is-done' : '') + (active === index ? ' is-active' : '') + '"><span class="flow-step-dot">' + (complete(index) ? '✓' : String(index + 1)) + '</span><span>' + app.esc(label) + '</span></div>').join('') + '</div>';
  }

  function leadProcessPanel(item) {
    const stages = ['Nuevo', 'Contactado', 'Cualificado', 'Propuesta enviada', 'Ganado'];
    const lost = item.stage === 'Perdido';
    const current = item.clientId ? 4 : Math.max(0, stages.indexOf(item.stage));
    const next = stages[Math.min(current + 1, stages.length - 1)];
    const steps = flowSteps(['Lead nuevo', 'Contactado', 'Cualificado', 'Propuesta', 'Cliente'], index => !lost && index < current, lost ? -1 : current);
    let nextAction = '';
    if (lost) nextAction = '<button type="button" class="btn btn-sm" data-action="reopen-lead" data-id="' + app.esc(item.id) + '">Reabrir oportunidad</button><span class="workflow-hint">Esta oportunidad está cerrada como perdida.</span>';
    else if (item.clientId) nextAction = '<button type="button" class="btn btn-primary btn-sm" data-action="detail" data-type="client" data-id="' + app.esc(item.clientId) + '">Abrir cliente →</button>' + (item.workId ? '<button type="button" class="btn btn-sm" data-action="detail" data-type="work" data-id="' + app.esc(item.workId) + '">Abrir obra →</button>' : '<button type="button" class="btn btn-sm" data-action="quick-new" data-type="work" data-client-id="' + app.esc(item.clientId) + '">Crear primera obra →</button>');
    else if (item.stage === 'Ganado') nextAction = '<span class="workflow-hint">Oportunidad ganada. Crea la ficha de cliente para continuar.</span><button type="button" class="btn btn-primary btn-sm" data-action="convert-lead" data-id="' + app.esc(item.id) + '">Crear cliente →</button>';
    else nextAction = '<span class="workflow-hint">Siguiente paso recomendado: ' + app.esc(item.stage === 'Propuesta enviada' ? 'convertirlo en cliente cuando acepte.' : 'marcar «' + next + '» cuando avances.') + '</span><button type="button" class="btn btn-sm" data-action="quick-new" data-type="event" data-lead-id="' + app.esc(item.id) + '">Programar seguimiento</button>' + (item.stage === 'Propuesta enviada' ? '<button type="button" class="btn btn-primary btn-sm" data-action="convert-lead" data-id="' + app.esc(item.id) + '">Pasar a cliente →</button>' : '<button type="button" class="btn btn-primary btn-sm" data-action="advance-lead" data-id="' + app.esc(item.id) + '">Avanzar a ' + app.esc(next) + ' →</button>');
    return '<section class="context-panel"><div class="context-panel-head"><div><p class="eyebrow">SIGUIENTE PASO</p><h3>Proceso comercial</h3><p>Avanza la oportunidad desde aquí sin volver a editarla.</p></div>' + app.badge(lost ? 'Perdido' : item.clientId ? 'Cliente' : item.stage || 'Nuevo') + '</div>' + steps + '<div class="workflow-next">' + nextAction + '</div>' + (item.clientId ? '<div class="quick-actions">' + quickAction('Crear obra', 'work', { type: 'client', item: app.data.clients.find(x => x.id === item.clientId) || { id: item.clientId } }, 'Empieza el proyecto') + quickAction('Crear presupuesto', 'quote', { type: 'client', item: app.data.clients.find(x => x.id === item.clientId) || { id: item.clientId } }, 'Prepara la propuesta') + '</div>' : '') + '</section>';
  }

  function clientWorkProcessPanel(type, item, id) {
    const works = type === 'client' ? app.data.works.filter(x => x.clientId === id) : [item];
    const workIds = new Set(works.map(x => x.id));
    const quotes = app.data.quotes.filter(x => type === 'client' ? x.clientId === id : x.workId === id);
    const invoices = app.data.invoices.filter(x => type === 'client' ? x.clientId === id : x.workId === id);
    const hasWork = works.length > 0;
    const hasQuote = quotes.length > 0;
    const hasInvoice = invoices.length > 0;
    const labels = ['Cliente', 'Obra', 'Presupuesto', 'Factura'];
    const done = [true, hasWork, hasQuote, hasInvoice];
    const active = done.findIndex((value, index) => index > 0 && !value);
    const focus = active < 0 ? 3 : active;
    const context = { type, item };
    const actions = type === 'client'
      ? quickAction('Crear obra', 'work', context, 'Organiza un nuevo proyecto') + quickAction('Presupuesto', 'quote', context, 'Detalla y envía una oferta') + quickAction('Nueva tarea', 'task', context, 'Apunta el siguiente trabajo') + quickAction('Programar cita', 'event', context, 'Llamada, visita o reunión')
      : quickAction('Nueva tarea', 'task', context, 'Planifica el trabajo') + quickAction('Presupuesto', 'quote', context, 'Detalla horas y materiales') + quickAction('Registrar gasto', 'expense', context, 'Controla el coste de obra') + quickAction('Añadir documento', 'document', context, 'Guarda planos y archivos');
    const hint = !hasWork && type === 'client' ? 'Empieza creando una obra para tener juntos tareas, presupuestos y documentos.' : !hasQuote ? 'Añade un presupuesto cuando quieras concretar el alcance y el precio.' : !hasInvoice ? 'Al aceptar el presupuesto, conviértelo en factura desde su ficha.' : 'Toda la actividad de este proyecto está reunida aquí.';
    return '<section class="context-panel"><div class="context-panel-head"><div><p class="eyebrow">CLIENTE Y PROYECTOS</p><h3>Flujo de trabajo</h3><p>' + app.esc(hint) + '</p></div></div>' + flowSteps(labels, index => done[index], focus) + '<div class="quick-actions">' + actions + '</div></section>';
  }

  function relatedRecord(type, item) {
    const title = item.name || item.title || item.number || item.company || 'Registro';
    let subtitle = '';
    let amount = '';
    if (type === 'work') { subtitle = item.address || app.selected(app.data.clients, item.clientId); amount = app.money(item.budget); }
    else if (type === 'quote' || type === 'invoice') { subtitle = app.dateFmt(item.date); amount = app.money(app.total(item)); }
    else if (type === 'task') { subtitle = item.due ? 'Vence ' + app.dateFmt(item.due) : 'Sin fecha límite'; }
    else if (type === 'payment') { subtitle = 'Cobro · ' + app.dateFmt(item.date); amount = app.money(item.amount); }
    else if (type === 'expense') { subtitle = item.vendor || item.category || 'Gasto de obra'; amount = app.money(item.amount); }
    else if (type === 'document') { subtitle = item.kind || 'Documento'; }
    else if (type === 'event') { subtitle = app.dateFmt(item.date) + (item.time ? ' · ' + item.time : ''); }
    return '<button type="button" class="related-record" data-action="detail" data-type="' + type + '" data-id="' + app.esc(item.id) + '"><span class="related-record-main"><strong>' + app.esc(title) + '</strong><small>' + app.esc(subtitle) + '</small></span><span class="related-record-end">' + (item.status ? app.badge(item.status) : '') + (amount ? '<strong>' + app.esc(amount) + '</strong>' : '') + '</span><span class="related-record-arrow">›</span></button>';
  }

  function relationshipGroup(label, type, items) {
    if (!items.length) return '';
    return '<section class="relationship-group"><div class="relationship-group-title"><h4>' + app.esc(label) + '</h4><span>' + items.length + '</span></div><div class="relationship-list">' + items.map(item => relatedRecord(type, item)).join('') + '</div></section>';
  }

  function renderRelationships(type, item, id) {
    let groups = '';
    let history = '';
    if (type === 'client') {
      const works = app.data.works.filter(x => x.clientId === id);
      const workIds = new Set(works.map(x => x.id));
      const related = record => record.clientId === id || workIds.has(record.workId);
      const invoices = app.data.invoices.filter(related);
      const invoiceIds = new Set(invoices.map(invoice => invoice.id));
      const sections = [
        ['Obras', 'work', works], ['Presupuestos', 'quote', app.data.quotes.filter(related)],
        ['Facturas', 'invoice', invoices], ['Cobros', 'payment', app.data.payments.filter(payment => invoiceIds.has(payment.invoiceId))],
        ['Tareas', 'task', app.data.tasks.filter(related)], ['Documentos', 'document', app.data.documents.filter(related)],
        ['Citas', 'event', app.data.events.filter(related)]
      ];
      groups = sections.map(([label, kind, records]) => relationshipGroup(label, kind, records)).join('');
      const recent = sections.flatMap(([, kind, records]) => records.map(record => ({ kind, record, date: record.date || record.createdAt || record.due || '' })))
        .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
      if (recent.length) history = '<section class="relationship-group"><div class="relationship-group-title"><h4>Movimientos recientes</h4></div><div class="relationship-list">' +
        recent.map(({ kind, record }) => relatedRecord(kind, record)).join('') + '</div></section>';
      if (item.sourceLeadId) {
        const source = app.data.leads.find(x => x.id === item.sourceLeadId);
        if (source) groups = '<div class="source-lead-note">Convertido desde el lead <button type="button" data-action="detail" data-type="lead" data-id="' + app.esc(source.id) + '">' + app.esc(source.name || source.company || 'Abrir oportunidad') + ' ↗</button></div>' + groups;
      }
    } else if (type === 'work') {
      groups = relationshipGroup('Tareas', 'task', app.data.tasks.filter(x => x.workId === id)) + relationshipGroup('Presupuestos', 'quote', app.data.quotes.filter(x => x.workId === id)) + relationshipGroup('Facturas', 'invoice', app.data.invoices.filter(x => x.workId === id)) + relationshipGroup('Gastos', 'expense', app.data.expenses.filter(x => x.workId === id)) + relationshipGroup('Documentos', 'document', app.data.documents.filter(x => x.workId === id)) + relationshipGroup('Citas', 'event', app.data.events.filter(x => x.workId === id));
    }
    return groups ? '<div class="relationships"><div class="relationships-heading"><div><p class="eyebrow">HISTORIAL RELACIONADO</p><h3>' + (type === 'client' ? 'Actividad del cliente' : 'Actividad de la obra') + '</h3></div></div>' + history + '<div class="relationship-grid">' + groups + '</div></div>' : '';
  }

  function activityContext(type, item) {
    const client = type === 'client' ? item : type === 'work' ? app.data.clients.find(row => row.id === item.clientId) : null;
    const lead = type === 'lead' ? item : app.data.leads.find(row => row.id === (item.sourceLeadId || (client && client.sourceLeadId) || ''));
    return {
      type,
      id: item.id,
      leadId: lead ? lead.id : type === 'lead' ? item.id : '',
      clientId: type === 'client' ? item.id : type === 'work' ? item.clientId || '' : item.clientId || (lead && lead.clientId) || '',
      workId: type === 'work' ? item.id : type === 'lead' ? item.workId || '' : '',
      ownerType: type,
      ownerId: item.id
    };
  }

  function findActivity(id) {
    for (const [type, collection] of [['lead', 'leads'], ['client', 'clients'], ['work', 'works']]) {
      for (const record of app.data[collection]) {
        const activity = (record.activityLog || []).find(row => row.id === id);
        if (activity) return { activity, record, ownerType: type, ownerId: record.id };
      }
    }
    return null;
  }

  function activitiesFor(type, item) {
    const sources = [{ type, record: item }];
    if (type === 'lead') {
      const client = app.data.clients.find(row => row.id === item.clientId) || app.data.clients.find(row => row.sourceLeadId === item.id);
      if (client) sources.push({ type: 'client', record: client });
      app.data.works.filter(work => work.id === item.workId || work.sourceLeadId === item.id || (client && work.clientId === client.id)).forEach(record => sources.push({ type: 'work', record }));
    }
    if (type === 'client') {
      app.data.works.filter(work => work.clientId === item.id).forEach(record => sources.push({ type: 'work', record }));
      app.data.leads.filter(lead => lead.clientId === item.id || (item.sourceLeadId && lead.id === item.sourceLeadId)).forEach(record => sources.push({ type: 'lead', record }));
    }
    if (type === 'work') {
      const client = app.data.clients.find(row => row.id === item.clientId);
      if (client) sources.push({ type: 'client', record: client });
      app.data.leads.filter(lead => lead.workId === item.id || (client && lead.clientId === client.id) || (item.sourceLeadId && lead.id === item.sourceLeadId)).forEach(record => sources.push({ type: 'lead', record }));
    }
    const found = new Map();
    sources.forEach(source => (source.record.activityLog || []).forEach(activity => {
      if (!found.has(activity.id)) found.set(activity.id, Object.assign({}, activity, { activityOwnerType: source.type, activityOwnerId: source.record.id }));
    }));
    return Array.from(found.values()).sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  function activityTimeline(type, item) {
    if (!['lead', 'client', 'work'].includes(type)) return '';
    const context = activityContext(type, item);
    const activities = activitiesFor(type, item);
    const icons = { Llamada: '☎', WhatsApp: '◉', Correo: '✉', Visita: '⌖', Reunión: '◷', Nota: '✎' };
    const rows = activities.length ? activities.map(activity => '<article class="activity-entry"><span class="activity-mark" aria-hidden="true">' + (icons[activity.kind] || '•') + '</span><div class="activity-entry-main"><div class="activity-meta"><strong>' + app.esc(activity.kind || 'Nota') + '</strong><time datetime="' + app.esc(activity.date || '') + '">' + app.esc(app.dateFmt(activity.date) + (activity.time ? ' · ' + activity.time : '')) + '</time></div><p>' + app.esc(activity.summary || '') + '</p>' + (activity.nextDate ? '<small class="activity-followup">Próximo seguimiento · ' + app.esc(app.dateFmt(activity.nextDate)) + '</small>' : '') + '</div><div class="activity-entry-actions"><button type="button" class="tiny-btn" data-action="edit-activity" data-id="' + app.esc(activity.id) + '" aria-label="Editar actividad">Editar</button><button type="button" class="tiny-btn danger" data-action="delete-activity" data-id="' + app.esc(activity.id) + '" aria-label="Eliminar actividad">×</button></div></article>').join('') : '<div class="activity-empty"><strong>Aún no hay contactos registrados</strong><p>Guarda aquí llamadas, WhatsApp, correos, visitas y notas para que el equipo conozca el historial.</p></div>';
    return '<section class="activity-panel"><div class="activity-panel-head"><div><p class="eyebrow">SEGUIMIENTO COMERCIAL</p><h3>Historial de contactos</h3><p>Un registro compartido de lo hablado y el siguiente paso.</p></div><button type="button" class="btn btn-primary btn-sm" data-action="new-activity" data-type="' + app.esc(context.type) + '" data-id="' + app.esc(context.id) + '">＋ Registrar contacto</button></div><div class="activity-list">' + rows + '</div></section>';
  }

  function openActivityForm(type, contextId, activityId, whatsappMessage, channel) {
    const found = activityId ? findActivity(activityId) : null;
    const existing = found && found.activity;
    const record = existing ? null : (type === 'lead' ? app.data.leads.find(row => row.id === contextId) : type === 'client' ? app.data.clients.find(row => row.id === contextId) : app.data.works.find(row => row.id === contextId));
    const context = existing ? { type: existing.contextType || type || 'lead', id: existing.contextId || contextId || '', leadId: existing.leadId || '', clientId: existing.clientId || '', workId: existing.workId || '', ownerType: found.ownerType, ownerId: found.ownerId } : record ? activityContext(type, record) : null;
    if (!context) return;
    const item = existing || { kind: channel || (whatsappMessage ? 'WhatsApp' : 'Llamada'), date: app.today, time: '', summary: (whatsappMessage || '').slice(0, 1200), nextDate: '' };
    const select = app.ACTIVITY_TYPES.map(kind => '<option value="' + app.esc(kind) + '"' + (kind === item.kind ? ' selected' : '') + '>' + app.esc(kind) + '</option>').join('');
    const modal = '<div class="modal-backdrop" data-action="backdrop"><section class="modal activity-modal" role="dialog" aria-modal="true" aria-labelledby="activity-title"><div class="modal-head"><h2 id="activity-title">' + (existing ? 'Editar contacto' : 'Registrar contacto') + '</h2><button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><form id="activity-form" data-id="' + app.esc(existing ? existing.id : '') + '" data-context-type="' + app.esc(context.type) + '" data-context-id="' + app.esc(context.id) + '" data-lead-id="' + app.esc(context.leadId) + '" data-client-id="' + app.esc(context.clientId) + '" data-work-id="' + app.esc(context.workId) + '" data-owner-type="' + app.esc(context.ownerType) + '" data-owner-id="' + app.esc(context.ownerId) + '"><div class="modal-body"><p class="modal-note">' + (whatsappMessage ? 'Usa este registro después de pulsar Enviar en WhatsApp. Puedes ajustar el texto para que coincida con lo que enviaste.' : 'Este contacto quedará guardado en el historial de la ficha y sincronizado con tus dispositivos.') + '</p><div class="fields"><div class="field"><label for="activity-kind">Tipo de contacto</label><select id="activity-kind" name="kind" required>' + select + '</select></div><div class="field"><label for="activity-date">Fecha</label><input id="activity-date" name="date" type="date" value="' + app.esc(item.date || app.today) + '" required></div><div class="field"><label for="activity-time">Hora (opcional)</label><input id="activity-time" name="time" type="time" value="' + app.esc(item.time || '') + '"></div><div class="field"><label for="activity-next-date">Próximo seguimiento</label><input id="activity-next-date" name="nextDate" type="date" value="' + app.esc(item.nextDate || '') + '"><span class="hint">La fecha queda visible en el historial y actualiza el seguimiento del lead.</span></div><div class="field full"><label for="activity-summary">Resumen de la conversación</label><textarea id="activity-summary" name="summary" rows="4" maxlength="1200" required placeholder="Qué se habló, qué pidió el cliente y qué acordaron…">' + app.esc(item.summary || '') + '</textarea></div></div></div><div class="modal-foot"><span></span><div><button type="button" class="btn" data-action="close-modal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar contacto</button></div></div></form></section></div>';
    app.$('#modal-root').innerHTML = modal;
    const summary = app.$('#activity-summary');
    if (!existing && summary) setTimeout(() => summary.focus(), 30);
  }

  function saveActivity(form) {
    const id = form.dataset.id;
    const found = id ? findActivity(id) : null;
    const existing = found && found.activity;
    const values = Object.fromEntries(new FormData(form).entries());
    values.kind = app.ACTIVITY_TYPES.includes(values.kind) ? values.kind : 'Nota';
    values.date = String(values.date || '').trim();
    values.time = String(values.time || '').trim();
    values.summary = String(values.summary || '').trim();
    values.nextDate = String(values.nextDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date) || Number.isNaN(new Date(values.date + 'T12:00:00').getTime())) return app.toast('Indica una fecha válida para el contacto.', 'bad');
    if (values.nextDate && (!/^\d{4}-\d{2}-\d{2}$/.test(values.nextDate) || Number.isNaN(new Date(values.nextDate + 'T12:00:00').getTime()))) return app.toast('La fecha del próximo seguimiento no es válida.', 'bad');
    if (!values.summary) return app.toast('Escribe un breve resumen de lo hablado.', 'bad');
    const time = app.nowIso();
    if (values.nextDate && values.nextDate < values.date) return app.toast('El próximo seguimiento debe ser el mismo día o posterior al contacto.', 'bad');
    const ownerType = form.dataset.ownerType;
    const ownerCollection = ownerType === 'lead' ? 'leads' : ownerType === 'client' ? 'clients' : ownerType === 'work' ? 'works' : '';
    const ownerId = form.dataset.ownerId;
    const ownerRecord = ownerCollection && app.data[ownerCollection].find(row => row.id === ownerId);
    if (!ownerRecord) return app.toast('No se encontró la ficha donde guardar el contacto. Vuelve a abrirla e inténtalo de nuevo.', 'bad');
    const entry = Object.assign({}, existing || {}, values, { id: existing ? existing.id : app.uid(), leadId: form.dataset.leadId || '', clientId: form.dataset.clientId || '', workId: form.dataset.workId || '', contextType: form.dataset.contextType || '', contextId: form.dataset.contextId || '', activityOwnerType: ownerType, activityOwnerId: ownerId, createdAt: existing ? existing.createdAt : time, updatedAt: time });
    const contextLead = entry.leadId && app.data.leads.find(row => row.id === entry.leadId);
    const generatedTasks = [];
    let taskUpdated = false;
    let syncedLead = false;
    if (!app.commitChange(() => {
      ownerRecord.activityLog = Array.isArray(ownerRecord.activityLog) ? ownerRecord.activityLog : [];
      if (existing) {
        const index = ownerRecord.activityLog.findIndex(row => row.id === existing.id);
        if (index < 0) ownerRecord.activityLog.unshift(entry); else ownerRecord.activityLog[index] = entry;
      } else ownerRecord.activityLog.unshift(entry);
      ownerRecord.updatedAt = time;
      if (contextLead) {
        if (entry.nextDate) { contextLead.nextDate = entry.nextDate; contextLead.updatedAt = time; syncedLead = true; }
        else if (existing && existing.nextDate && contextLead.nextDate === existing.nextDate) { contextLead.nextDate = ''; contextLead.updatedAt = time; syncedLead = true; }
      }
      if (entry.nextDate && (entry.contextType !== 'lead' || entry.clientId || entry.workId)) {
        const relatedTask = app.data.tasks.find(task => task.sourceActivityId === entry.id && app.isTaskOpen(task));
        const taskValues = { title: 'Seguimiento · ' + (entry.kind || 'Contacto'), clientId: entry.clientId || '', workId: entry.workId || '', due: entry.nextDate, category: 'General', priority: 'Media', status: 'Pendiente', description: 'Seguimiento generado desde el historial: ' + entry.summary, sourceActivityId: entry.id, updatedAt: time };
        if (relatedTask) { Object.assign(relatedTask, taskValues); taskUpdated = true; }
        else { const task = Object.assign({ id: app.uid(), createdAt: time }, taskValues); app.data.tasks.unshift(task); generatedTasks.push(task); }
      } else if (!entry.nextDate && existing) {
        const relatedTask = app.data.tasks.find(task => task.sourceActivityId === entry.id && app.isTaskOpen(task));
        if (relatedTask) { relatedTask.status = 'Cancelada'; relatedTask.updatedAt = time; }
      }
    })) return;
    app.$('#modal-root').innerHTML = '';
    app.renderDetail(entry.contextType, entry.contextId);
    app.toast((existing ? 'Contacto actualizado' : 'Contacto guardado') + (generatedTasks.length ? ' y tarea de seguimiento creada' : taskUpdated ? ' y tarea de seguimiento actualizada' : '') + (syncedLead ? '; seguimiento del lead actualizado' : '') + '.', 'good');
  }

  function deleteActivity(id) {
    const found = findActivity(id);
    const entry = found && found.activity;
    if (!entry || !confirm('¿Eliminar este contacto del historial?')) return;
    const time = app.nowIso();
    if (!app.commitChange(() => {
      found.record.activityLog = (found.record.activityLog || []).filter(row => row.id !== id);
      found.record.updatedAt = time;
      const lead = entry.leadId && app.data.leads.find(row => row.id === entry.leadId);
      if (lead && entry.nextDate && lead.nextDate === entry.nextDate) { lead.nextDate = ''; lead.updatedAt = time; }
      const task = app.data.tasks.find(row => row.sourceActivityId === id && app.isTaskOpen(row));
      if (task) { task.status = 'Cancelada'; task.updatedAt = time; }
    })) return;
    if (entry.contextType && entry.contextId) app.renderDetail(entry.contextType, entry.contextId); else app.render();
    app.toast('Contacto eliminado del historial.', 'good');
  }

  function openConvertLead(id) {
    const lead = app.data.leads.find(x => x.id === id);
    if (!lead) return;
    const label = lead.company || lead.name || 'este contacto';
    const summary = [lead.name, lead.phone, lead.email, app.num(lead.value) ? 'Valor estimado: ' + app.money(lead.value) : ''].filter(Boolean).join(' · ');
    const modal = '<div class="modal-backdrop" data-action="backdrop"><section class="modal conversion-modal" role="dialog" aria-modal="true" aria-labelledby="convert-title"><div class="modal-head"><h2 id="convert-title">Pasar oportunidad a cliente</h2><button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><div class="modal-body"><div class="conversion-intro"><span class="quick-action-icon">↗</span><div><strong>' + app.esc(label) + '</strong><p>' + app.esc(summary || 'Se conservarán los datos del contacto y el historial del lead.') + '</p></div></div><p class="conversion-question">¿Qué quieres preparar ahora?</p><div class="conversion-choices"><button type="button" class="conversion-choice" data-action="convert-lead-finish" data-create-work="false" data-id="' + app.esc(id) + '"><span class="choice-mark">1</span><span><strong>Crear solo el cliente</strong><small>Podrás abrir su ficha y crear la obra más tarde.</small></span><span class="choice-arrow">→</span></button><button type="button" class="conversion-choice is-recommended" data-action="convert-lead-finish" data-create-work="true" data-id="' + app.esc(id) + '"><span class="choice-mark">2</span><span><strong>Crear cliente y primera obra</strong><small>Recomendado si ya está aprobado el trabajo. La obra quedará vinculada al contacto.</small></span><span class="choice-arrow">→</span></button></div><p class="modal-note conversion-footnote">El lead seguirá guardado como historial y quedará enlazado al cliente creado.</p></div></section></div>';
    app.$('#modal-root').innerHTML = modal;
  }

  function sameLocationValue(field, left, right) {
    if (['latitude', 'longitude'].includes(field)) {
      const leftBlank = left == null || left === '';
      const rightBlank = right == null || right === '';
      if (leftBlank || rightBlank) return leftBlank === rightBlank;
      return Number(String(left).replace(',', '.')) === Number(String(right).replace(',', '.'));
    }
    return String(left == null ? '' : left).trim() === String(right == null ? '' : right).trim();
  }
  function sameLinkedValue(field, left, right) {
    const leftBlank = left == null || left === '';
    const rightBlank = right == null || right === '';
    if (leftBlank || rightBlank) return leftBlank === rightBlank;
    if (['budget', 'value', 'amount', 'taxRate', 'progress', 'probability'].includes(field)) {
      const leftNumber = app.parsedNumber(left);
      const rightNumber = app.parsedNumber(right);
      return leftNumber != null && rightNumber != null && leftNumber === rightNumber;
    }
    if ((Array.isArray(left) || Array.isArray(right) || (typeof left === 'object' && typeof right === 'object')) && left && right) {
      try { return JSON.stringify(left) === JSON.stringify(right); } catch (_) { return false; }
    }
    return sameLocationValue(field, left, right);
  }
  function syncLinkedFields(target, previousValues, nextValues, time, force) {
    if (!target || !nextValues) return false;
    let changed = false;
    Object.keys(nextValues).forEach(field => {
      const nextValue = nextValues[field] == null ? '' : nextValues[field];
      const previousValue = previousValues && previousValues[field] != null ? previousValues[field] : '';
      const currentValue = target[field] == null ? '' : target[field];
      if (force) {
        if (nextValue === '') return;
      } else if (currentValue !== '' && !sameLinkedValue(field, currentValue, previousValue)) return;
      if (sameLinkedValue(field, currentValue, nextValue)) return;
      target[field] = Array.isArray(nextValue) || (nextValue && typeof nextValue === 'object') ? app.clone(nextValue) : nextValue;
      changed = true;
    });
    if (changed) target.updatedAt = time;
    return changed;
  }
  function syncChangedFields(target, previousValues, nextValues, time) {
    if (!target || !nextValues) return false;
    let changed = false;
    Object.keys(nextValues).forEach(field => {
      const previousValue = previousValues && previousValues[field] != null ? previousValues[field] : '';
      const nextValue = nextValues[field] == null ? '' : nextValues[field];
      const currentValue = target[field] == null ? '' : target[field];
      if (sameLinkedValue(field, previousValue, nextValue) || sameLinkedValue(field, currentValue, nextValue)) return;
      target[field] = Array.isArray(nextValue) || (nextValue && typeof nextValue === 'object') ? app.clone(nextValue) : nextValue;
      changed = true;
    });
    if (changed) target.updatedAt = time;
    return changed;
  }
  function locationValues(record) {
    const item = record || {};
    return { island: item.island || '', address: item.address || '', latitude: item.latitude == null ? '' : item.latitude, longitude: item.longitude == null ? '' : item.longitude };
  }
  function sharedContactValues(record) {
    const item = record || {};
    const keys = ['name', 'company', 'phone', 'email', 'taxId', 'notes', ...app.CONTACT_FIELDS.map(([key]) => key)];
    return Object.fromEntries(keys.map(key => [key, item[key] ?? '']));
  }
  function locationChanged(previous, next) {
    const before = locationValues(previous);
    const after = locationValues(next);
    return Object.keys(after).some(field => !sameLocationValue(field, before[field], after[field]));
  }
  function syncSharedLocation(target, previous, next, time) {
    if (!locationChanged(previous, next)) return false;
    return syncChangedFields(target, locationValues(target), locationValues(next), time);
  }
  function clientForLead(lead) {
    return app.data.clients.find(item => item.id === lead.clientId) ||
      app.data.clients.find(item => item.sourceLeadId === lead.id) || null;
  }
  function leadsForClient(client) {
    return app.data.leads.filter(lead => clientForLead(lead)?.id === client.id);
  }
  function worksForClient(client) {
    const leads = leadsForClient(client);
    return app.data.works.filter(work => work.clientId === client.id || (!work.clientId &&
      leads.some(lead => work.id === lead.workId || work.sourceLeadId === lead.id)));
  }
  function syncLocationFromWork(work, previous, time) {
    if (work.separateAddress || (previous && previous.clientId !== work.clientId)) return false;
    const client = app.data.clients.find(item => item.id === work.clientId);
    if (!client) return false;
    const before = previous && !previous.separateAddress ? previous : client;
    const previousClient = app.clone(client);
    if (!locationChanged(before, work)) return false;
    const updatedClient = syncSharedLocation(client, before, work, time);
    return syncClientRelatedData(client, previousClient, time, { sourceWorkId: work.id, previousLocation: before }) || updatedClient;
  }
  function syncGeneratedValue(record, field, replacements, time) {
    if (!record) return false;
    const current = String(record[field] == null ? '' : record[field]);
    const replacement = (replacements || []).find(pair => pair[0] && pair[0] !== pair[1] && current === pair[0]);
    if (!replacement) return false;
    record[field] = replacement[1];
    record.updatedAt = time;
    return true;
  }
  function syncDraftInvoiceTitle(quoteId, previousTitle, nextTitle, time) {
    if (!quoteId || !previousTitle || previousTitle === nextTitle) return false;
    let changed = false;
    app.data.invoices.filter(item => item.sourceQuoteId === quoteId && item.status === 'Borrador' && item.title === previousTitle).forEach(invoice => {
      invoice.title = nextTitle;
      invoice.updatedAt = time;
      changed = true;
    });
    return changed;
  }
  function syncWorkGeneratedTitles(work, previousName, time) {
    if (!work || !previousName || previousName === work.name) return false;
    let changed = false;
    const rules = [
      ['tasks', 'Trabajo · '], ['quotes', 'Presupuesto · '], ['events', 'Visita de obra · '],
      ['documents', 'Documento · '], ['expenses', 'Gasto de obra · ']
    ];
    rules.forEach(([collection, prefix]) => {
      app.data[collection].filter(item => item.workId === work.id && (collection !== 'quotes' || item.status === 'Borrador')).forEach(item => {
        const oldTitle = item.title;
        if (syncGeneratedValue(item, 'title', [[prefix + previousName, prefix + work.name]], time)) {
          changed = true;
          if (collection === 'quotes') changed = syncDraftInvoiceTitle(item.id, oldTitle, item.title, time) || changed;
        }
      });
    });
    return changed;
  }
  function syncClientGeneratedTitles(client, previous, time) {
    if (!client || !previous) return false;
    const oldLabel = previous.company || previous.name || '';
    const nextLabel = client.company || client.name || '';
    let changed = false;
    const rules = [['tasks', 'Tarea · '], ['quotes', 'Presupuesto · '], ['events', 'Cita · ']];
    rules.forEach(([collection, prefix]) => {
      app.data[collection].filter(item => item.clientId === client.id && !item.workId && (collection !== 'quotes' || item.status === 'Borrador')).forEach(item => {
        const oldTitle = item.title;
        if (syncGeneratedValue(item, 'title', [[prefix + oldLabel, prefix + nextLabel]], time)) {
          changed = true;
          if (collection === 'quotes') changed = syncDraftInvoiceTitle(item.id, oldTitle, item.title, time) || changed;
        }
      });
    });
    return changed;
  }
  function syncClientDefaultWorkName(work, previousClient, client, time) {
    const oldLabel = previousClient.company || previousClient.name || '';
    const nextLabel = client.company || client.name || '';
    return syncGeneratedValue(work, 'name', [
      ['Obra · ' + oldLabel, 'Obra · ' + nextLabel],
      ['Nueva obra · ' + (previousClient.name || ''), 'Nueva obra · ' + (client.name || '')]
    ], time);
  }
  function syncLeadDefaultWorkName(work, previousLead, lead, time) {
    const oldLabel = previousLead.company || previousLead.name || '';
    const nextLabel = lead.company || lead.name || '';
    return syncGeneratedValue(work, 'name', [
      ['Obra · ' + oldLabel, 'Obra · ' + nextLabel],
      ['Nueva obra · ' + (previousLead.name || ''), 'Nueva obra · ' + (lead.name || '')]
    ], time);
  }
  function syncWorkRelatedData(work, previous, time) {
    if (!work || !previous) return false;
    let changed = false;
    if (work.name !== previous.name) changed = syncWorkGeneratedTitles(work, previous.name || '', time) || changed;
    app.data.events.filter(item => item.workId === work.id).forEach(event => {
      changed = syncLinkedFields(event, locationValues(previous), locationValues(work), time, false) || changed;
    });
    const oldClientId = previous.clientId || '';
    const nextClientId = work.clientId || '';
    if (oldClientId !== nextClientId) {
      const previousClient = app.data.clients.find(item => item.id === oldClientId);
      const nextClient = app.data.clients.find(item => item.id === nextClientId);
      if (previousClient && nextClient) {
        const previousName = work.name;
        changed = syncClientDefaultWorkName(work, previousClient, nextClient, time) || changed;
        if (work.name !== previousName) changed = syncWorkGeneratedTitles(work, previousName, time) || changed;
      }
      ['tasks', 'events', 'documents', 'expenses', 'quotes', 'invoices'].forEach(collection => {
        app.data[collection].filter(item => item.workId === work.id).forEach(item => {
          if (['quotes', 'invoices'].includes(collection) && item.status !== 'Borrador') return;
          const itemClientId = item.clientId || '';
          if (itemClientId !== '' && itemClientId !== oldClientId) return;
          if (itemClientId === nextClientId) return;
          item.clientId = nextClientId;
          item.updatedAt = time;
          changed = true;
        });
      });
    }
    return changed;
  }
  function syncLeadRelatedData(lead, previous, time) {
    const client = clientForLead(lead);
    let changed = false;
    if (client) {
      const previousClient = app.clone(client);
      const before = sharedContactValues(previous);
      const after = sharedContactValues(lead);
      before.company ||= before.name;
      after.company ||= after.name;
      changed = syncChangedFields(client, before, after, time);
      changed = syncSharedLocation(client, previous, lead, time) || changed;
      changed = syncClientRelatedData(client, previousClient, time, { sourceLeadId: lead.id, previousLocation: previous }) || changed;
    }
    const works = client ? worksForClient(client) : app.data.works.filter(work => !work.clientId &&
      (work.id === lead.workId || work.sourceLeadId === lead.id));
    works.forEach(work => {
      const previousWork = app.clone(work);
      if (!client && !work.separateAddress) changed = syncSharedLocation(work, previous, lead, time) || changed;
      if (!work.budgetSourceQuoteId && !sameLinkedValue('budget', previous.value, lead.value)) {
        changed = syncLinkedFields(work, { budget: app.num(previous.value) }, { budget: app.num(lead.value) }, time, false) || changed;
      }
      changed = syncLeadDefaultWorkName(work, previous, lead, time) || changed;
      changed = syncWorkRelatedData(work, previousWork, time) || changed;
    });
    return changed;
  }
  function syncClientRelatedData(client, previous, time, { sourceWorkId, sourceLeadId, previousLocation = previous } = {}) {
    let changed = false;
    leadsForClient(client).filter(lead => lead.id !== sourceLeadId).forEach(lead => {
      changed = syncChangedFields(lead, sharedContactValues(previous), sharedContactValues(client), time) || changed;
      changed = syncSharedLocation(lead, previousLocation, client, time) || changed;
    });
    const previousClientLocation = locationValues(previous);
    const nextLocation = locationValues(client);
    worksForClient(client).filter(work => work.id !== sourceWorkId).forEach(work => {
      const previousWork = app.clone(work);
      if (!work.separateAddress) changed = syncSharedLocation(work, previousLocation, client, time) || changed;
      changed = syncClientDefaultWorkName(work, previous, client, time) || changed;
      changed = syncWorkRelatedData(work, previousWork, time) || changed;
    });
    app.data.events.filter(event => event.clientId === client.id && !event.workId).forEach(event => {
      changed = syncLinkedFields(event, previousClientLocation, nextLocation, time, false) || changed;
    });
    changed = syncClientGeneratedTitles(client, previous, time) || changed;
    return changed;
  }

  function convertLead(id, createWork) {
    const lead = app.data.leads.find(x => x.id === id);
    if (!lead) return;
    if (lead.clientId) { app.setView('clients'); app.renderDetail('client', lead.clientId); return; }
    const time = app.nowIso();
    const client = { id: app.uid(), name: lead.name || '', company: lead.company || lead.name || '', phone: lead.phone || '', email: lead.email || '', island: lead.island || '', address: lead.address || '', latitude: lead.latitude == null ? '' : lead.latitude, longitude: lead.longitude == null ? '' : lead.longitude, notes: lead.notes || '', createdAt: time, updatedAt: time, sourceLeadId: lead.id };
    for (const key of ['taxId', ...app.CONTACT_FIELDS.map(([field]) => field)]) if (lead[key]) client[key] = lead[key];
    const work = createWork ? { id: app.uid(), name: lead.company ? 'Obra · ' + lead.company : 'Nueva obra · ' + lead.name, clientId: client.id, island: lead.island || '', address: lead.address || '', latitude: lead.latitude == null ? '' : lead.latitude, longitude: lead.longitude == null ? '' : lead.longitude, status: 'Pendiente', budget: app.num(lead.value), progress: 0, notes: 'Creada desde el lead. Completa dirección, fechas y alcance.', createdAt: time, updatedAt: time, sourceLeadId: lead.id } : null;
    if (!app.commitChange(() => {
      app.data.clients.unshift(client);
      if (work) app.data.works.unshift(work);
      const currentLead = app.data.leads.find(x => x.id === id);
      currentLead.stage = 'Ganado';
      currentLead.clientId = client.id;
      currentLead.workId = work ? work.id : '';
      currentLead.updatedAt = time;
    })) return;
    app.$('#modal-root').innerHTML = '';
    app.setView(work ? 'works' : 'clients');
    app.renderDetail(work ? 'work' : 'client', work ? work.id : client.id);
    app.toast(work ? 'Cliente y primera obra creados. Ya puedes organizar tareas y presupuestos.' : 'Lead convertido en cliente. Ya puedes crear su primera obra desde esta ficha.', 'good');
  }

  function updateLeadStage(id, stage) {
    const lead = app.data.leads.find(x => x.id === id);
    if (!lead || !app.STATUS.lead.includes(stage)) return;
    if (app.commitChange(() => { lead.stage = stage; lead.updatedAt = app.nowIso(); })) {
      app.renderDetail('lead', id);
      app.toast('Oportunidad actualizada: ' + stage + '.', 'good');
    }
  }

  function advanceLead(id) {
    const lead = app.data.leads.find(x => x.id === id);
    if (!lead) return;
    const stages = ['Nuevo', 'Contactado', 'Cualificado', 'Propuesta enviada'];
    const index = stages.indexOf(lead.stage);
    if (index < 0 || index >= stages.length - 1) { openConvertLead(id); return; }
    updateLeadStage(id, stages[index + 1]);
  }

  function openQuickNew(target) {
    const type = target.dataset.type;
    const preset = {};
    if (target.dataset.clientId) preset.clientId = target.dataset.clientId;
    if (target.dataset.workId) preset.workId = target.dataset.workId;
    const lead = target.dataset.leadId ? app.data.leads.find(x => x.id === target.dataset.leadId) : null;
    if (lead && type === 'event') {
      preset.title = 'Seguimiento · ' + (lead.company || lead.name || 'oportunidad');
      preset.date = lead.nextDate || app.today;
      preset.kind = 'Llamada';
      preset.island = lead.island || '';
      preset.notes = 'Seguimiento comercial de ' + (lead.company || lead.name || 'la oportunidad') + (lead.phone ? ' · Teléfono: ' + lead.phone : '');
    }
    const client = preset.clientId ? app.data.clients.find(x => x.id === preset.clientId) : null;
    const work = preset.workId ? app.data.works.find(x => x.id === preset.workId) : null;
    if (type === 'work' && client) {
      preset.island = preset.island || client.island || '';
      preset.address = preset.address || client.address || '';
      preset.latitude = preset.latitude == null ? client.latitude == null ? '' : client.latitude : preset.latitude;
      preset.longitude = preset.longitude == null ? client.longitude == null ? '' : client.longitude : preset.longitude;
    }
    if (type === 'event') {
      const source = work || client;
      if (work && !preset.clientId && work.clientId) preset.clientId = work.clientId;
      preset.island = preset.island || (source && source.island) || '';
      preset.address = preset.address || (source && source.address) || '';
      preset.latitude = preset.latitude == null ? source && source.latitude != null ? source.latitude : '' : preset.latitude;
      preset.longitude = preset.longitude == null ? source && source.longitude != null ? source.longitude : '' : preset.longitude;
    }
    if (type === 'work' && client) preset.name = 'Obra · ' + (client.company || client.name);
    if (type === 'quote') preset.title = 'Presupuesto · ' + (work ? work.name : client ? (client.company || client.name) : '');
    if (type === 'task') preset.title = (work ? 'Trabajo · ' + work.name : client ? 'Tarea · ' + (client.company || client.name) : '');
    if (type === 'event' && !preset.title && (work || client)) preset.title = (work ? 'Visita de obra · ' + work.name : 'Cita · ' + (client.company || client.name));
    if (type === 'document' && work) preset.title = 'Documento · ' + work.name;
    if (type === 'expense' && work) preset.title = 'Gasto de obra · ' + work.name;
    app.openForm(type, '', preset);
  }

  function inheritSiteFields(form, changedName) {
    const type = form.dataset.type;
    if (!['work', 'task', 'quote', 'invoice', 'event', 'document'].includes(type)) return;
    const clientSelect = app.$('[name="clientId"]', form);
    const workSelect = app.$('[name="workId"]', form);
    let relatedWork = workSelect && workSelect.value ? app.data.works.find(item => item.id === workSelect.value) : null;
    if (changedName === 'clientId' && relatedWork && relatedWork.clientId !== (clientSelect && clientSelect.value)) {
      workSelect.value = '';
      workSelect.dataset.inherited = 'true';
      relatedWork = null;
    }
    if (changedName === 'workId' && relatedWork && clientSelect) {
      clientSelect.value = relatedWork.clientId || '';
      clientSelect.dataset.inherited = 'true';
    }
    const relatedClientId = relatedWork && relatedWork.clientId || (clientSelect && clientSelect.value) || '';
    const relatedClient = app.data.clients.find(item => item.id === relatedClientId);
    const source = relatedWork || relatedClient;
    if (!source) return;
    const resetSharedAddress = type === 'work' && form.dataset.id && changedName === 'clientId' &&
      !form.elements.namedItem('separateAddress').checked;
    ['island', 'address', 'latitude', 'longitude'].forEach(name => {
      const input = app.$('[name="' + name + '"]', form);
      if (!input || (!resetSharedAddress && input.value && input.dataset.inherited !== 'true')) return;
      const value = source[name];
      input.value = value == null ? '' : String(value);
      input.dataset.inherited = 'true';
    });
  }

  function handleClientesObrasAction(action, target) {
    if (action === 'quick-new') { openQuickNew(target); return true; }
    if (action === 'lead-temperature') {
      const lead = app.data.leads.find(item => item.id === target.dataset.id);
      const temperature = target.dataset.temperature;
      if (lead && app.LEAD_TEMPERATURES.includes(temperature) && temperature !== lead.temperature &&
          app.commitChange(() => { lead.temperature = temperature; lead.updatedAt = app.nowIso(); })) {
        app.render();
        app.renderDetail('lead', lead.id);
      }
      return true;
    }
    if (action === 'convert-lead') { openConvertLead(target.dataset.id); return true; }
    if (action === 'convert-lead-finish') { convertLead(target.dataset.id, target.dataset.createWork === 'true'); return true; }
    if (action === 'advance-lead') { advanceLead(target.dataset.id); return true; }
    if (action === 'reopen-lead') { updateLeadStage(target.dataset.id, 'Nuevo'); return true; }
    if (action === 'log-whatsapp-notice') { openActivityForm(target.dataset.type, target.dataset.id, '', target.dataset.message); return true; }
    if (action === 'new-activity') { openActivityForm(target.dataset.type, target.dataset.id); return true; }
    if (action === 'edit-activity') { openActivityForm('', '', target.dataset.id); return true; }
    if (action === 'delete-activity') { deleteActivity(target.dataset.id); return true; }
    if (action === 'edit-work-contact') {
      app.openForm('client', target.dataset.id);
      app.$('#entity-form').dataset.returnToWork = target.dataset.workId;
      return true;
    }
    return false;
  }

  return {
    handleClientesObrasAction,
    activitiesFor,
    activityTimeline,
    clientForLead,
    clientWorkProcessPanel,
    inheritSiteFields,
    leadProcessPanel,
    leadsForClient,
    locationValues,
    openActivityForm,
    relationshipGroup,
    renderRelationships,
    sameLinkedValue,
    sameLocationValue,
    saveActivity,
    syncClientRelatedData,
    syncLeadRelatedData,
    syncLinkedFields,
    syncLocationFromWork,
    syncWorkRelatedData,
    workQuickActions
  };
};
