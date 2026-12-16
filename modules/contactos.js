(window.GestionClientesModules ||= Object.create(null))["contactos"] = function (app) {
  'use strict';

  const INBOX_KEY = 'gestion_clientes_inbox_v1';
  const whatsappSends = new Map();
  const whatsappSendLabels = {
    pending: 'Enviando por WhatsApp…',
    sent: 'Mensaje enviado por WhatsApp.',
    cancelled: 'Envío cancelado.',
    failed: 'No se pudo confirmar el envío. Revisa la conversación en WhatsApp antes de repetirlo.'
  };
  const nativeWhatsApp = window.GestionClientesDesktopBridge?.whatsappStatus && window.GestionClientesDesktopBridge;
  let relay;
  try { relay = JSON.parse(sessionStorage.getItem('gc-whatsapp-relay') || 'null'); } catch (_) {}
  async function relayRequest(path, payload) {
    const response = await fetch(relay.url + path, {
      method: payload === undefined ? 'GET' : 'POST',
      headers: { Authorization: 'Bearer ' + relay.token, ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: payload === undefined ? undefined : JSON.stringify(payload),
      redirect: 'error',
      cache: 'no-store'
    });
    if (!response.ok) throw new Error('Conector no disponible');
    return response.json();
  }
  const whatsapp = nativeWhatsApp || {
    whatsappStatus: (connect = false) => relay ? relayRequest(connect ? '/connect' : '/status', connect ? {} : undefined) : { status: 'idle' },
    whatsappSend: async (phone, message) => {
      if (!relay || !confirm('¿Enviar este borrador por WhatsApp a +' + phone + '?')) return null;
      return (await relayRequest('/send', { phone, message })).sent;
    }
  };
  const whatsappLabels = {
    idle: 'Sin vincular',
    connecting: 'Esperando conexión',
    connected: 'WhatsApp conectado',
    error: 'Conexión cerrada. Vuelve a conectar.'
  };
  let whatsappPolling = false;
  let pendingWhatsAppImport = null;

  if (document.addEventListener) document.addEventListener('change', async event => {
    if (event.target.id !== 'whatsapp-import-file') return;
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      event.target.value = '';
      return app.toast('El chat supera el límite de 2 MB.', 'bad');
    }
    try {
      const text = await file.text();
      if (!text.trim() || text.includes('\u0000')) throw new Error('El archivo no parece un chat de texto.');
      const textarea = document.getElementById('whatsapp-import-text');
      if (!textarea) return;
      textarea.value = text.slice(0, 4000);
      textarea.focus();
      app.toast('Chat cargado. Pulsa «Preparar lead» y revisa los datos.', 'good');
    } catch (error) {
      app.toast(error.message || 'No se pudo leer el archivo de chat.', 'bad');
    } finally {
      event.target.value = '';
    }
  });

  async function updateWhatsApp(connect = false) {
    const panel = document.getElementById('inbox-whatsapp');
    if (!panel) return;
    let result;
    try { result = await whatsapp.whatsappStatus(connect); }
    catch (_) { result = { status: 'error' }; }
    if (!panel.isConnected || !result) return;
    panel.querySelector('[role="status"]').textContent = whatsappLabels[result.status];
    const image = panel.querySelector('img');
    image.hidden = !result.qr;
    if (result.qr) image.src = result.qr;
    else image.removeAttribute('src');
    panel.querySelector('[data-action="inbox-whatsapp-connect"]').hidden =
      (!nativeWhatsApp && !relay) || ['connecting', 'connected'].includes(result.status);
    const pairing = panel.querySelector('[data-whatsapp-pairing]');
    if (pairing) {
      pairing.hidden = result.status === 'connected';
      if (result.status === 'connected' || result.status === 'error') pairing.querySelector('output').textContent = '';
    }
    if (whatsappPolling) return;
    if (['connecting', 'connected'].includes(result.status)) {
      whatsappPolling = true;
      setTimeout(() => {
        whatsappPolling = false;
        void updateWhatsApp();
      }, 1000);
    }
  }
  app.TITLES.inbox = 'Bandeja';
  function parseSharedLead(text) {
    const raw = String(text || '').replace(/\r/g, '').trim().slice(0, 4000);
    const lines = raw.split('\n').map(line => line.trim().replace(/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s+-\s*/, '').replace(/^\[?\d{1,2}:\d{2}(?::\d{2})?[,\]]\s*/, '')).filter(Boolean);
    const normalizePhone = value => {
      let digits = String(value || '').replace(/[^\d]/g, '');
      if (digits.startsWith('00')) digits = digits.slice(2);
      if (digits.startsWith('34') && digits.length === 11) return '+' + digits;
      if (digits.length === 9) return digits;
      if (digits.length >= 10 && digits.length <= 15) return '+' + digits;
      return '';
    };
    const labelledPhone = raw.match(/(?:tel[eé]fono|m[oó]vil|whatsapp|contacto|ll[aá]mame)\s*[:.]?\s*(\+?\d[\d\s().-]{6,}\d)/i);
    const waPhone = raw.match(/(?:wa\.me\/|api\.whatsapp\.com\/send\?phone=)(\+?\d{9,15})/i);
    const phoneMatches = raw.match(/\+?\d[\d\s().-]{6,}\d/g) || [];
    const validCandidates = [labelledPhone && labelledPhone[1], waPhone && waPhone[1], ...phoneMatches]
      .filter(Boolean).map(normalizePhone).filter(Boolean);
    const phone = validCandidates.find(value => value.startsWith('+')) || validCandidates[0] || '';
    const emails = raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig) || [];
    const sharedTitle = raw.match(/^(?:cliente\s*:\s*)?chat de whatsapp con\s+([^\n,;]{2,90})/i);
    const explicitName = sharedTitle || raw.match(/(?:nombre|cliente|contacto)\s*[:.-]\s*([^\n,;]{2,90})/i);
    const senderNames = lines.map(line => {
      const withoutClock = line.replace(/^.*?\]\s*/, '').replace(/^\+?\d[\d\s().-]{6,}\d\s*:?\s*/, '');
      const sender = withoutClock.match(/^([^:]{2,90}):\s+/);
      return sender ? sender[1].trim() : '';
    });
    const bareName = lines.find(line => !/[:@]/.test(line) && line.length <= 90 && !/(?:hola|buenas|necesit|quiero|busco|gracias|principio de a[nñ]o)/i.test(line));
    const nameLine = (explicitName && explicitName[1] || bareName || senderNames.find(value => value && !/^(?:tel[eé]fono|m[oó]vil|correo|email|direcci[oó]n|cliente|contacto)$/i.test(value)) || '')
      .replace(/^(?:nombre|cliente|contacto)\s*[:.-]\s*/i, '').trim();
    const validName = nameLine.length >= 2 && nameLine.length <= 90 && !nameLine.includes('@') && !/\d{5,}/.test(nameLine) &&
      !/^(?:cliente|contacto|desconocido|unknown|yo|t[uú])$/i.test(nameLine) &&
      !/^https?:\/\//i.test(nameLine) && !/(?:^|\b)(hola|buenas|buenos d[ií]as|buenas tardes|presupuesto|instalaci[oó]n|placas|paneles|tel[eé]fono|direcci[oó]n|necesit|quiero|busco|gracias|vale|ok|perfecto|dejamos|principio de a[nñ]o)\b/i.test(nameLine);
    const addressMatch = raw.match(/(?:direcci[oó]n|calle|avenida|av\.?|ubicaci[oó]n|estoy en|vivo en)\s*[:,-]?\s*([^\n,;]{4,100})/i);
    const placeMatch = raw.match(/\b(?:en|desde|municipio de)\s+([A-ZÁÉÍÓÚÑ][\p{L}-]+(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}-]+){0,2})/u);
    const requestMatch = raw.match(/(?:necesit(?:o|a|amos)|busc(?:o|a|amos)|presupuesto|me interesa|interesa|quiere|quiero|solicita|instalar|instalaci[oó]n de|poner)\s+([^\n]{3,240})/i);
    const contextMatch = raw.match(/(?:\d{1,3}\s*(?:paneles?|placas?)|\d+(?:[,.]\d+)?\s*kwh|\d+(?:[,.]\d+)?\s*kwp?|bater[ií]as?|autoconsumo|fotovoltaic[oa]s?)[^\n]*/i);
    const address = addressMatch ? addressMatch[1].trim() : placeMatch ? placeMatch[1].trim() : '';
    const request = requestMatch ? requestMatch[0].trim() : '';
    const workContext = [request, contextMatch && contextMatch[0].trim()].filter((value, index, list) => value && list.indexOf(value) === index).join(' · ');
    const followupMatch = raw.match(/(?:lo dejamos|hablamos|retomamos|mejor|vuelv[eo]|escr[ií]beme|contacta(?:me)?|para|a partir de)\s+(?:para\s+)?(?:principio|comienzo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|despu[eé]s|m[aá]s adelante)[^\n]*/i);
    const followup = followupMatch ? followupMatch[0].trim() : '';
    const detail = [workContext, followup && 'Seguimiento acordado: ' + followup].filter(Boolean).join(' · ');
    const missing = [];
    if (!nameLine) missing.push('¿Cuál es tu nombre y apellido?');
    if (!phone) missing.push('¿Me indicas un teléfono de contacto con prefijo (por ejemplo, +34)?');
    if (!address) missing.push('¿En qué municipio o dirección está la instalación?');
    if (!workContext && !followup) missing.push('¿Qué trabajo necesitas: instalación fotovoltaica, ampliación, batería o reparación?');
    if (!/(?:kwh|factura|consumo|recibo)/i.test(raw)) missing.push('Para dimensionarla, ¿puedes enviar una factura de luz reciente o el consumo mensual aproximado?');
    if (!/(?:techo|tejado|cubierta|azotea|suelo|plano)/i.test(raw)) missing.push('¿La instalación iría en un tejado/cubierta o en el suelo?');
    const notes = ['Conversación recibida por WhatsApp:', raw].join('\n').slice(0, 1200);
    return {
      name: validName ? nameLine : '', phone, email: emails[0] || '', address, source: 'WhatsApp', rawText: raw,
      concern: detail, notes, followup,
      whatsappIntake: {
        summary: detail || 'Aún no se identifica el trabajo solicitado.',
        detected: [validName && 'Nombre: ' + nameLine, phone && 'Teléfono: ' + phone, emails[0] && 'Correo: ' + emails[0], address && 'Ubicación: ' + address].filter(Boolean),
        missing,
        questionsText: missing.length ? 'Hola, para poder ayudarte con la instalación, ¿me confirmas: ' + missing.map(question => question.replace(/^¿|\?$/g, '')).join('; ') + '?' : ''
      }
    };
  }
  function normalizedContactText(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function contactCandidates(parsed, includeAll = false) {
    const candidates = [];
    const byId = new Map();
    const linkedLeads = client => (app.data.leads || []).filter(record => record.clientId === client.id || client.sourceLeadId === record.id);
    const linkedWorks = client => (app.data.works || []).filter(record => record.clientId === client.id);
    (app.data.clients || []).forEach(record => {
      const candidate = { type: 'client', record, aliases: [record, ...linkedLeads(record), ...linkedWorks(record)] };
      candidates.push(candidate);
      byId.set('client:' + record.id, candidate);
    });
    (app.data.leads || []).forEach(record => {
      const client = (app.data.clients || []).find(item => item.id === record.clientId || item.sourceLeadId === record.id);
      if (client) {
        const candidate = byId.get('client:' + client.id);
        if (candidate && !candidate.aliases.includes(record)) candidate.aliases.push(record);
        return;
      }
      const candidate = { type: 'lead', record, aliases: [record] };
      candidates.push(candidate);
      byId.set('lead:' + record.id, candidate);
    });
    (app.data.works || []).forEach(record => {
      const client = (app.data.clients || []).find(item => item.id === record.clientId);
      const lead = (app.data.leads || []).find(item => item.id === record.sourceLeadId || item.workId === record.id || (client && item.clientId === client.id));
      candidates.push({ type: 'work', record, aliases: [record, client, lead].filter(Boolean) });
    });
    const phone = app.phoneDigits ? app.phoneDigits(parsed.phone) : String(parsed.phone || '').replace(/\D/g, '');
    const email = String(parsed.email || '').trim().toLocaleLowerCase('es');
    const strong = new Set();
    const matchAliases = candidate => candidate.type === 'work' ? [candidate.record] : candidate.aliases;
    if (phone.length >= 9) candidates.filter(candidate => candidate.aliases.some(alias =>
      matchAliases(candidate).includes(alias) &&
      (app.phoneDigits ? app.phoneDigits(alias.phone) : String(alias.phone || '').replace(/\D/g, '')) === phone
    )).forEach(candidate => strong.add(candidate));
    if (email) candidates.filter(candidate => matchAliases(candidate).some(alias => String(alias.email || '').trim().toLocaleLowerCase('es') === email))
      .forEach(candidate => strong.add(candidate));
    if (strong.size) return Array.from(strong);
    const name = normalizedContactText(parsed.name);
    if (name.length >= 3) {
      const named = candidates.filter(candidate => matchAliases(candidate).some(alias => [alias.name, alias.company]
        .some(value => normalizedContactText(value) === name)));
      if (named.length) return named;
    }
    return includeAll ? candidates : [];
  }
  function openLeadDraft(parsed) {
    app.setView('leads');
    app.openForm('lead', null, parsed);
    const form = document.getElementById('entity-form');
    if (form) {
      const field = form.querySelector('[name="notes"]');
      if (field) field.value = parsed.notes;
      const source = form.querySelector('[name="source"]');
      if (source && !Array.from(source.options).some(option => option.value === 'WhatsApp')) {
        const option = document.createElement('option'); option.value = 'WhatsApp'; option.textContent = 'WhatsApp'; source.add(option);
      }
      if (source) source.value = 'WhatsApp';
      if (field) field.focus();
    }
    const phone = parsed.phone ? 'Teléfono detectado: ' + parsed.phone : 'No he encontrado un teléfono; lo puedes pedir abajo.';
    app.toast(phone + ' Revisa el borrador y confirma antes de guardarlo.', parsed.phone ? 'good' : '');
    return true;
  }
  function alreadyImported(candidate, parsed, fingerprint) {
    const aliases = candidate.aliases || [candidate.record];
    const logs = aliases.flatMap(record => Array.isArray(record.activityLog) ? record.activityLog : []);
    if (logs.some(activity => activity.whatsappImportFingerprint === fingerprint)) return true;
    const text = normalizedContactText(parsed.rawText);
    if (!text) return false;
    const sample = text.slice(0, Math.min(400, text.length));
    const isLegacyCopy = value => {
      const existing = normalizedContactText(value);
      return sample.length >= 120 ? existing.includes(sample) : existing === text;
    };
    return logs.some(activity => isLegacyCopy(activity.summary));
  }
  function mergeSharedTextIntoContact(candidate, parsed) {
    const record = candidate.record;
    const fields = [
      ['name', parsed.name, 'Nombre'], ['phone', parsed.phone, 'Teléfono'],
      ['email', parsed.email, 'Correo'], ['address', parsed.address, 'Dirección'],
      ['concern', parsed.concern, 'Trabajo solicitado']
    ];
    if (candidate.type === 'lead') fields.push(['source', parsed.source, 'Origen']);
    const destinations = candidate.type === 'work'
      ? candidate.aliases.filter(alias => alias && ((app.data.leads || []).includes(alias) || (app.data.clients || []).includes(alias)))
      : candidate.aliases.filter(alias => alias && (candidate.type === 'client' ? alias === record || (app.data.leads || []).includes(alias) : alias === record));
    if (!destinations.length && candidate.type !== 'work') destinations.push(record);
    const missingFields = destinations.flatMap(destination => fields
      .filter(([key, value]) => value && !String(destination[key] || '').trim())
      .map(([key, value, label]) => ({ destination, key, value, label })))
      .filter((entry, index, list) => list.findIndex(other => other.destination === entry.destination && other.key === entry.key) === index);
    const fingerprint = app.CORE?.fingerprint ? app.CORE.fingerprint({ text: parsed.rawText }) : normalizedContactText(parsed.rawText);
    const duplicate = alreadyImported(candidate, parsed, fingerprint);
    const now = app.nowIso();
    const lead = candidate.type === 'lead' ? record : candidate.aliases.find(alias => (app.data.leads || []).includes(alias));
    const client = candidate.type === 'client' ? record : candidate.aliases.find(alias => app.data.clients.includes(alias));
    const linkedWorks = ['lead', 'client'].includes(candidate.type)
      ? (app.data.works || []).filter(item => (candidate.type === 'lead' && (item.id === record.workId || item.sourceLeadId === record.id)) || (client && item.clientId === client.id))
      : [];
    const work = candidate.type === 'work' ? record : linkedWorks.length === 1 ? linkedWorks[0] : null;
    const activity = duplicate ? null : {
      id: app.uid(), kind: 'WhatsApp', date: String(now).slice(0, 10) || app.today,
      time: (String(now).match(/T(\d{2}:\d{2})/) || [])[1] || '', summary: parsed.rawText,
      leadId: lead ? lead.id : '', clientId: client ? client.id : record.clientId || '',
      workId: work ? work.id : '', contextType: candidate.type, contextId: record.id,
      activityOwnerType: candidate.type, activityOwnerId: record.id,
      whatsappImportFingerprint: fingerprint, createdAt: now, updatedAt: now
    };
    if (missingFields.length || activity) {
      const saved = app.commitChange(() => {
        missingFields.forEach(({ destination, key, value }) => { destination[key] = value; });
        if (activity) {
          record.activityLog = Array.isArray(record.activityLog) ? record.activityLog : [];
          record.activityLog.unshift(activity);
        }
        record.updatedAt = now;
      });
      if (!saved) {
        app.toast('No se pudo guardar la importación. La ficha no se ha modificado.', 'bad');
        return true;
      }
    }
    pendingWhatsAppImport = null;
    app.setView(candidate.type === 'client' ? 'clients' : candidate.type === 'work' ? 'works' : 'leads');
    app.renderDetail(candidate.type, record.id);
    const label = record.company || record.name || 'la ficha existente';
    const added = Array.from(new Set(missingFields.map(entry => entry.label)));
    const message = (duplicate ? 'Ese chat ya estaba en el historial de ' : 'Chat añadido a la ficha de ') + label +
      (added.length ? '. Completé: ' + added.join(', ') + '.' : duplicate ? '; no repetí la conversación.' : '. Los datos ya estaban completos.');
    app.toast(message, 'good');
    return true;
  }
  function showContactMatchChoices(parsed, matches) {
    pendingWhatsAppImport = parsed;
    app.setView('leads');
    const root = document.getElementById('modal-root');
    if (!root) return app.toast('Hay varias fichas posibles. Abre la Bandeja para elegir el contacto.', 'bad');
    const options = matches.map(candidate => {
      const record = candidate.record;
      const client = candidate.type === 'work' ? (app.data.clients || []).find(item => item.id === record.clientId) : null;
      const name = candidate.type === 'work'
        ? (client && (client.name || client.company) || record.name || 'Obra') + ' · Obra: ' + (record.name || 'Sin nombre')
        : record.company || record.name || (candidate.type === 'client' ? 'Cliente' : 'Lead');
      return '<button type="button" class="btn" data-action="whatsapp-import-match" data-type="' + candidate.type + '" data-id="' + app.esc(record.id) + '">' +
        app.esc(name) + ' · ' + (candidate.type === 'client' ? 'Cliente' : candidate.type === 'work' ? 'Obra' : 'Lead') + (record.phone ? ' · ' + app.esc(record.phone) : '') + '</button>';
    }).join('');
    const matched = matches.length > 0 && contactCandidates(parsed).length > 0;
    root.innerHTML = '<div class="modal-backdrop" data-action="backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="whatsapp-match-title"><div class="modal-head"><h2 id="whatsapp-match-title">¿A qué ficha añado este chat?</h2><button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><div class="modal-body"><p>' + (matched ? 'Hay varias fichas que coinciden. Elige la correcta para añadir el chat sin mezclar datos.' : 'No he podido reconocer con seguridad la ficha. Elige el lead, cliente o la obra ya creada para guardar allí la conversación. Así evitas duplicar el cliente.') + '</p>' + (parsed.whatsappIntake.detected.length ? '<p>' + parsed.whatsappIntake.detected.map(app.esc).join(' · ') + '</p>' : '') + '<div class="field"><label for="whatsapp-match-filter">Buscar ficha por nombre, teléfono o obra</label><input id="whatsapp-match-filter" type="search" autocomplete="off" placeholder="Escribe para filtrar"></div><div class="quick-actions" data-whatsapp-match-list>' + options + '<button type="button" class="btn btn-primary" data-action="whatsapp-import-new-lead">Crear un lead nuevo</button></div><p role="status" data-whatsapp-match-empty hidden>No hay fichas con ese texto.</p></div></section></div>';
    const filter = root.querySelector?.('#whatsapp-match-filter');
    filter?.addEventListener('input', () => {
      const query = normalizedContactText(filter.value);
      const buttons = Array.from(root.querySelectorAll('[data-action="whatsapp-import-match"]'));
      buttons.forEach(button => { button.hidden = !!query && !normalizedContactText(button.textContent).includes(query); });
      const empty = root.querySelector('[data-whatsapp-match-empty]');
      if (empty) empty.hidden = buttons.some(button => !button.hidden);
    });
    return true;
  }
  function receiveSharedText(text) {
    const parsed = parseSharedLead(text);
    const matches = contactCandidates(parsed);
    if (matches.length === 1) return mergeSharedTextIntoContact(matches[0], parsed);
    if (matches.length > 1) return showContactMatchChoices(parsed, matches);
    const existing = contactCandidates({}, true);
    if (existing.length) return showContactMatchChoices(parsed, existing);
    return openLeadDraft(parsed);
  }
  window.__gcReceiveWhatsAppShare = encoded => {
    try { return receiveSharedText(decodeURIComponent(escape(atob(String(encoded || ''))))); }
    catch (_) { app.toast('No se pudo leer el mensaje compartido. Puedes pegarlo en la Bandeja.', 'bad'); return false; }
  };
  function migrateInbox() {
    try {
      const pending = localStorage.getItem(INBOX_KEY);
      if (!pending) return;
      const legacy = JSON.parse(pending);
      if (!Array.isArray(legacy)) throw new Error('Formato de bandeja inválido');
      const known = new Set(app.data.inbox.map(entry => entry.id));
      const entries = app.CORE.migrateInboxEntries(legacy).filter(entry => !known.has(entry.id));
      if (entries.length && !app.commitChange(() => { app.data.inbox.push(...entries); })) return;
      localStorage.removeItem(INBOX_KEY);
      app.mirrorBridgeStorage();
    } catch (_) { app.toast('No se pudo importar la bandeja anterior. Se conserva la copia local.', 'bad'); }
  }

  function readInbox() {
    const groups = new Map();
    for (const entry of app.data.inbox) {
      if (!['lead', 'client'].includes(entry.type) || !entry.contactId) continue;
      const id = entry.type + ':' + entry.contactId;
      if (!groups.has(id)) groups.set(id, { id, type: entry.type, contactId: entry.contactId, messages: [] });
      if (typeof entry.text === 'string' && entry.text) groups.get(id).messages.push(entry);
    }
    return Array.from(groups.values(), thread => {
      thread.messages.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
      return thread;
    });
  }

  function renderInbox() {
    const config = nativeWhatsApp ? '' :
      '<details data-whatsapp-config><summary>Conector del ordenador (opcional)</summary><div class="field"><label>Dirección HTTPS<input type="url" data-whatsapp-url value="' +
      app.esc(relay?.url || '') + '"></label></div><div class="field"><label>Clave de acceso<input type="password" data-whatsapp-token autocomplete="off"></label></div>' +
      app.btn('Guardar conector', 'inbox-whatsapp-configure', 'btn-sm') + '</details>';
    const pairing = nativeWhatsApp || !relay ? '' :
      '<details data-whatsapp-pairing><summary>Vincular con número</summary>' +
      '<div class="field">' +
      '<label>Número de WhatsApp con prefijo internacional<input type="tel" inputmode="tel" data-whatsapp-phone placeholder="+34"></label></div>' +
      app.btn('Obtener código', 'inbox-whatsapp-pair', 'btn-sm') + '<div><output aria-live="polite"></output></div></details>';
    const connection = app.card('Conexión de WhatsApp',
      '<div id="inbox-whatsapp"><p role="status">Comprobando conexión</p>' +
      (!nativeWhatsApp && !relay ? '<p>Abre tus borradores en la app de WhatsApp con «Revisar en WhatsApp».</p>' : '') + config + pairing +
      '<img class="inbox-whatsapp-qr" hidden alt="QR para Dispositivos vinculados de WhatsApp" width="320" height="320">' +
      app.btn('Conectar WhatsApp', 'inbox-whatsapp-connect', 'btn-sm') + '</div>');
    setTimeout(() => void updateWhatsApp(), 0);
    const heading = '<div class="page-head"><div><h1>Bandeja</h1><p class="page-sub">Guarda borradores y mensajes manuales. Se sincronizan al usar la misma cuenta en el PC y el móvil.</p></div><div class="head-actions">' + (app.cloudUser ? app.btn('Sincronizar ahora', 'cloud-sync', 'btn-sm') : '') + app.assistantButton('inbox', '', 'Redactar con IA local') + '</div></div>';
    let threads;
    try { threads = readInbox(); }
    catch (_) { return heading + app.card('Bandeja no disponible', '<p>Revisa el almacenamiento de este dispositivo.</p>'); }
    const contacts = [['lead', app.data.leads], ['client', app.data.clients]].flatMap(([type, rows]) => rows.map(row =>
      '<option value="' + app.esc(type + ':' + row.id) + '">' + (type === 'lead' ? 'Lead · ' : 'Cliente · ') + app.esc(row.name || row.company || '') + '</option>')).join('');
    const create = '<form id="inbox-create"><div class="field"><label for="inbox-contact">Vincular ficha</label><select id="inbox-contact" name="contact" required><option value="">Selecciona lead o cliente</option>' + contacts + '</select></div><button class="btn btn-primary" type="submit">Crear conversación</button></form>';
    const rows = threads.map(thread => {
      const lead = thread.type === 'lead' ? app.data.leads.find(row => row.id === thread.contactId) : null;
      const clientId = thread.type === 'client' ? thread.contactId : lead && lead.clientId;
      const client = app.data.clients.find(row => row.id === clientId);
      const contact = client || lead;
      const messages = thread.messages.map(message => {
        const url = message.draft && contact && app.whatsappUrl(contact.phone, message.text);
        const status = whatsappSends.get(message.id);
        const send = url && (nativeWhatsApp || relay) ? app.btn('Enviar por WhatsApp', 'inbox-whatsapp-send', 'btn-sm',
          ' data-id="' + app.esc(message.id) + '"' + (status === 'pending' ? ' disabled' : '')) +
          '<div role="status" data-whatsapp-send-status>' + app.esc(whatsappSendLabels[status] || '') + '</div>' : '';
        return '<div class="inbox-message"><strong>' + (message.draft ? 'Borrador' : 'Mensaje recibido · registro manual') + '</strong><p>' + app.esc(message.text) + '</p>' +
          (url ? '<a class="btn btn-sm" href="' + app.esc(url) + '" target="_blank" rel="noopener">Revisar en WhatsApp</a>' : '') + send + '</div>';
      }).join('');
      const link = contact ? app.btn('Abrir ficha', 'detail', 'btn-sm', ' data-type="' + (client ? 'client' : 'lead') + '" data-id="' + app.esc(contact.id) + '"') : '<span class="muted">Ficha no disponible</span>';
      const form = '<form class="inbox-message-form" data-thread-id="' + app.esc(thread.id) + '"><div class="field"><label>Tipo<select name="direction"><option value="incoming">Mensaje recibido</option><option value="draft">Borrador de respuesta</option></select></label></div><div class="field"><label>Texto<textarea name="text" required maxlength="4000" rows="3"></textarea></label></div><button type="submit" class="btn btn-sm">Guardar en bandeja</button></form>';
      return app.card(contact && (contact.name || contact.company) || 'Conversación', '<div class="inbox-history">' + messages + '</div>' + form, 'WhatsApp', link);
    }).join('');
    const capture = '<form id="whatsapp-import"><div class="field"><label for="whatsapp-import-text">Pega aquí el mensaje o el chat exportado</label><textarea id="whatsapp-import-text" name="text" rows="5" maxlength="4000" required placeholder="Pega el texto copiado de WhatsApp Business…"></textarea><label for="whatsapp-import-file">O abre un chat exportado (.txt)</label><input id="whatsapp-import-file" type="file" accept=".txt,text/plain,application/octet-stream"><span class="hint">La app prepara un borrador y detecta los datos que aparezcan en el texto. Revisa y completa el teléfono antes de guardarlo.</span></div><button class="btn btn-primary" type="submit">Preparar lead</button></form>';
    const replies = '<div class="quick-actions">' + [
      ['Solicitar datos', 'Para prepararte una propuesta, ¿me compartes tu nombre, ubicación de la instalación y un teléfono de contacto?'],
      ['Concertar visita', 'Gracias por escribirnos. ¿Qué día y horario te vienen bien para una visita?'],
      ['Agradecer contacto', 'Gracias por contactar con nosotros. He anotado tu consulta y te responderemos lo antes posible.']
    ].map(([label, message]) => '<button class="btn btn-sm" type="button" data-action="whatsapp-reply" data-message="' + app.esc(message) + '">' + label + '</button>').join('') + '</div>';
    return heading + connection + app.card('Crear lead desde WhatsApp Business', capture + '<p class="hint">En WhatsApp Business abre la conversación, pulsa ⋮ → Más → Exportar chat → Sin archivos multimedia y elige Gestión Clientes. Se importará el archivo de texto y se abrirá un borrador para revisar; el teléfono solo se rellenará si aparece escrito en el chat. Si Gestión Clientes no aparece en la lista, guarda la exportación .txt en el dispositivo y ábrela con el selector de archivos de aquí.</p>') + app.card('Respuestas rápidas', replies, 'Cópialas y pégalas en WhatsApp') + app.card('Nueva conversación manual', create) + rows;
  }

  async function sendWhatsApp(button) {
    const draft = app.data.inbox.find(row => row.id === button.dataset.id && row.draft);
    if (!draft || whatsappSends.get(draft.id) === 'pending') return;
    const lead = draft.type === 'lead' && app.data.leads.find(row => row.id === draft.contactId);
    const clientId = draft.type === 'client' ? draft.contactId : lead?.clientId;
    const contact = app.data.clients.find(row => row.id === clientId) || lead;
    const url = contact && app.whatsappUrl(contact.phone, '');
    if (!url) return;
    function showStatus(status) {
      whatsappSends.set(draft.id, status);
      const currentButton = Array.from(document.querySelectorAll('[data-action="inbox-whatsapp-send"]'))
        .find(item => item.dataset.id === draft.id);
      if (!currentButton) return;
      currentButton.disabled = status === 'pending';
      currentButton.parentElement.querySelector('[data-whatsapp-send-status]').textContent = whatsappSendLabels[status];
    }
    showStatus('pending');
    try {
      const sent = await whatsapp.whatsappSend(new URL(url).pathname.slice(1), draft.text);
      showStatus(sent === true ? 'sent' : sent === null ? 'cancelled' : 'failed');
    } catch (_) {
      showStatus('failed');
    }
  }

  async function pairWhatsApp(button) {
    const details = button.closest('[data-whatsapp-pairing]');
    if (!relay || !details || button.disabled) return;
    const phone = details.querySelector('[data-whatsapp-phone]').value.trim().replace(/^\+/, '').replace(/[\s()-]/g, '');
    const output = details.querySelector('output');
    if (!/^[1-9]\d{6,14}$/.test(phone)) {
      output.textContent = 'Introduce el número con su prefijo internacional.';
      return;
    }
    button.disabled = true;
    output.textContent = 'Solicitando código…';
    try {
      const { code } = await relayRequest('/pair', { phone });
      if (!code) throw new Error();
      output.textContent = 'Código: ' + code + '. En WhatsApp, abre Dispositivos vinculados, pulsa Vincular un dispositivo y elige Vincular con número de teléfono.';
      void updateWhatsApp();
    } catch (_) {
      output.textContent = 'No se pudo obtener el código. Comprueba el conector y vuelve a intentarlo.';
    } finally {
      button.disabled = false;
    }
  }

  function saveInboxForm(form) {
    if (form.id === 'whatsapp-import') {
      const message = String(new FormData(form).get('text') || '').trim();
      if (!message) return app.toast('Pega primero el mensaje de WhatsApp.', 'bad');
      receiveSharedText(message);
      return;
    }
    const fields = new FormData(form);
    const threads = readInbox();
    let entry;
    if (form.id === 'inbox-create') {
      const [type, ...parts] = String(fields.get('contact') || '').split(':');
      const contactId = parts.join(':');
      const contacts = type === 'lead' ? app.data.leads : type === 'client' ? app.data.clients : [];
      if (!contacts.some(record => record.id === contactId)) return app.toast('Selecciona una ficha válida.', 'bad');
      if (threads.some(row => row.type === type && row.contactId === contactId)) return app.toast('Ya existe una conversación para esta ficha.', 'bad');
      entry = { type, contactId };
    } else {
      const thread = threads.find(row => row.id === form.dataset.threadId);
      const content = String(fields.get('text') || '').trim();
      if (!thread || !content || content.length > 4000) return app.toast('Introduce un mensaje válido.', 'bad');
      entry = { type: thread.type, contactId: thread.contactId, text: content, draft: fields.get('direction') === 'draft' };
    }
    const timestamp = app.nowIso();
    if (app.commitChange(() => { app.data.inbox.push({ ...entry, id: app.uid(), createdAt: timestamp, updatedAt: timestamp }); })) app.render();
  }

  // ── Contactar hoy: cola priorizada, plantillas y registro al contactar ──
  function cqDays(date) {
    const start = Date.parse(String(date || '').slice(0, 10) + 'T00:00:00Z');
    return Number.isFinite(start) ? Math.max(0, (Date.parse(app.today + 'T00:00:00Z') - start) / 86400000) : null;
  }

  function cqLastContact(type, record) {
    return app.activitiesFor(type, record).find(activity => activity.kind !== 'Nota') || null;
  }

  function cqTemplate(lead, idle) {
    const first = String(lead.name || lead.company || '').trim().split(/\s+/)[0] || '';
    const me = (app.data.company.owner || '').trim().split(/\s+/)[0] || 'tu equipo';
    const firm = app.data.company.name || '';
    const hi = 'Hola' + (first ? ' ' + first : '') + ', soy ' + me + (firm ? ' de ' + firm : '') + '. ';
    if (lead.stage === 'Nuevo') return hi + 'Gracias por escribirnos. ¿Te va bien que te llame hoy para entender qué necesitas y ver si podemos pasar a verlo?';
    if (lead.stage === 'Contactado') return hi + 'Te escribo para retomar lo que hablamos. ¿Tienes un momento esta semana para concretar la visita?';
    if (lead.stage === 'Cualificado') return hi + 'Ya tengo lo necesario para prepararte la propuesta. ¿Quieres que te la envíe hoy o prefieres que antes lo veamos por teléfono?';
    if (lead.stage === 'Propuesta enviada') return hi + (idle > 10 ? 'Han pasado unos días desde la propuesta y no quiero que se te quede sin respuesta. ¿Pudiste revisarla? Si algo no te encaja, lo ajustamos.' : '¿Pudiste revisar la propuesta que te envié? Cualquier duda, te la explico en cinco minutos.');
    return hi + 'Quería saber cómo vas con esto. ¿Hablamos?';
  }
  function contactQueue() {
    const out = [];
    app.data.leads.forEach(l => {
      if (['Ganado', 'Perdido'].includes(l.stage) || (l.nextDate && l.nextDate > app.today)) return;
      const last = cqLastContact('lead', l);
      const idle = cqDays([last?.date, l.lastFollowupAt, l.createdAt].filter(Boolean).sort().at(-1)?.slice(0, 10)); const late = l.nextDate && l.nextDate <= app.today ? cqDays(l.nextDate) : null;
      if (late === null && (idle === null || idle < 7)) return;
      const score = (late !== null ? 40 + late * 3 : 0) + Math.min(idle || 0, 30) + Math.min((Number(l.value) || 0) / 1000, 30) + (l.stage === 'Propuesta enviada' ? 25 : l.stage === 'Nuevo' ? 20 : 0);
      out.push({ lead: l, idle, late, last, score });
    });
    return out.sort((a, b) => b.score - a.score);
  }
  const cqHeat = (q) => (q.late !== null && q.late > 2) || (q.idle || 0) > 14 ? 'hot' : ((q.late || 0) > 0 || (q.idle || 0) > 9) ? 'warm' : 'cool';
  function cqArc(queue, showEmptyMarkers = false) {
    const tones = queue.slice(0, 12).map(cqHeat);
    const decorative = showEmptyMarkers && tones.length === 0;
    const markers = decorative ? ['hot', 'hot', 'warm', 'cool', 'cool'] : tones;
    const dots = markers.map((tone, index) => {
      const angle = Math.PI * (1 - (index + 1) / (markers.length + 1));
      const x = (120 + 100 * Math.cos(angle)).toFixed(1);
      const y = (120 - 100 * Math.sin(angle)).toFixed(1);
      return '<circle class="cq-dot ' + tone + (decorative ? ' cq-dot-empty' : '') + '" cx="' + x + '" cy="' + y + '" r="5.5"/>';
    }).join('');
    return '<svg class="cq-arc" viewBox="0 0 240 132" aria-hidden="true"><path class="cq-arc-track" d="M20 120A100 100 0 0 1 220 120"/><line class="cq-horizon" x1="4" y1="120" x2="236" y2="120"/>' + dots + '</svg>';
  }
  function cqReason(entry) {
    if (entry.late === 0) return 'Seguimiento para hoy';
    if (entry.late > 0) return 'Seguimiento atrasado ' + entry.late + ' d';
    return 'Sin contacto desde hace ' + entry.idle + ' días';
  }

  function contactActions(type, record, idle, editable) {
    const digits = app.phoneDigits(record.phone);
    if (digits.length < 10 || digits.length > 15) return '<span class="muted small">Sin teléfono válido</span>';
    const attributes = ' data-action="queue-contact" data-type="' + type + '" data-id="' + app.esc(record.id) + '"';
    const draft = cqTemplate(record, idle || 0);
    const message = '<textarea aria-label="Mensaje sugerido" rows="4" data-contact-message' +
      (editable ? '' : ' hidden') + '>' + app.esc(draft) + '</textarea>';
    return (editable ? '<details class="cq-msg"><summary>Mensaje sugerido</summary>' + message + '</details>' : message) +
      '<a class="btn btn-primary btn-sm" href="tel:+' + digits + '"' + attributes + ' data-kind="Llamada">Llamar</a>' +
      (app.whatsappUrl(record.phone, '') ? '<a class="btn btn-sm" href="' + app.esc(app.whatsappUrl(record.phone, draft)) +
        '" target="_blank" rel="noopener"' + attributes + ' data-kind="WhatsApp">WhatsApp</a>' : '');
  }

  function renderContactQueue(queue) {
    const counts = { hot: 0, warm: 0, cool: 0 };
    for (const entry of queue) counts[cqHeat(entry)]++;
    const stats = ['Urgentes', 'Enfriándose', 'Al día'].map((label, index) => {
      const tone = ['hot', 'warm', 'cool'][index];
      return '<div><b class="' + tone + '">' + counts[tone] + '</b><span>' + label + '</span></div>';
    }).join('');
    const hero = '<section class="cq-hero">' + cqArc(queue) + '<div class="cq-hero-copy"><strong class="cq-big">' +
      queue.length + '</strong><span>' + (queue.length === 1 ? 'persona espera tu contacto' : 'personas esperan tu contacto') +
      '</span></div><div class="cq-stats">' + stats + '</div></section>';
    const cards = queue.map(entry => {
      const { lead, last, idle } = entry;
      const detail = [lead.company && lead.name ? lead.company : '', lead.island, lead.stage, lead.temperature].filter(Boolean).join(' · ');
      return '<article class="cq-card ' + cqHeat(entry) + '" data-contact-group><header><div><h2>' + app.esc(lead.name || lead.company) +
        '</h2><p>' + app.esc(detail) + '</p></div><span class="cq-value">' + app.esc(app.money(lead.value)) + '</span></header>' +
        '<p class="cq-why">' + app.esc(cqReason(entry)) + '</p>' +
        (last ? '<p class="cq-last"><b>' + app.esc(last.kind + ' · ' + app.dateFmt(last.date)) + '</b> ' + app.esc(String(last.summary || '').slice(0, 140)) +
        '</p>' : '<p class="cq-last">Todavía no hay contactos registrados.</p>') +
        '<div class="cq-actions">' + contactActions('lead', lead, idle, true) +
        '<button class="btn btn-sm" type="button" data-action="contact-snooze" data-id="' + app.esc(lead.id) + '">Posponer 2 días</button>' +
        '<button class="btn btn-sm" type="button" data-action="detail" data-type="lead" data-id="' + app.esc(lead.id) + '">Ficha</button></div></article>';
    }).join('');
    return app.header('Contacto', 'Contactar hoy') + hero + (cards ? '<div class="cq-list">' + cards + '</div>' :
      app.empty('Sin contactos pendientes', 'Los seguimientos para hoy aparecerán aquí.', 'lead', 'Añadir lead'));
  }

  function renderCallQueue(leads) {
    if (!leads.length) return app.card('Modo llamadas', '<p class="muted">Sin seguimientos programados para esta fecha.</p>');
    app.callQueueIndex = Math.max(0, Math.min(app.callQueueIndex, leads.length - 1));
    const lead = leads[app.callQueueIndex];
    const latest = app.activitiesFor('lead', lead).find(activity => activity.kind !== 'Nota');
    const who = lead.name || lead.company || 'Lead';
    const digits = app.phoneDigits(lead.phone);
    const phone = digits.length >= 10 && digits.length <= 15 ? '+' + digits : '';
    const contactAction = (kind, link) => '<a class="btn btn-sm" href="' + app.esc(link) + '"' +
      (kind === 'WhatsApp' ? ' target="_blank" rel="noopener"' : '') +
      ' data-action="queue-contact" data-id="' + app.esc(lead.id) + '" data-kind="' + kind + '">' + kind + '</a>';
    const buttons = phone ? contactAction('Llamar', 'tel:' + phone) + (app.whatsappUrl(phone, '') ? contactAction('WhatsApp', app.whatsappUrl(phone, '')) : '') : '';
    const navigation = '<div class="view-switch" aria-label="Seleccionar contacto"><button type="button" data-action="queue-step" data-delta="-1"' +
      (app.callQueueIndex === 0 ? ' disabled' : '') + '>Anterior</button><button type="button" data-action="queue-step" data-delta="1"' +
      (app.callQueueIndex === leads.length - 1 ? ' disabled' : '') + '>Siguiente</button></div>';
    return app.card('Modo llamadas', '<div class="context-panel"><div class="context-panel-head"><div><h3>' + app.esc(who) + '</h3><p>' +
      app.esc([lead.stage, lead.temperature, app.money(lead.value)].filter(Boolean).join(' · ')) + '</p></div>' +
      navigation + '</div><p>' + (latest ? 'Último contacto el ' + app.esc(app.dateFmt(latest.date)) + ' · ' + app.esc(latest.kind) : 'Sin contactos registrados') +
      '</p>' + (latest?.summary ? '<p>' + app.esc(latest.summary) + '</p>' : '') +
      (lead.contactHours ? '<p>Horario preferido · ' + app.esc(lead.contactHours) + '</p>' : '') +
      (lead.pinnedNote ? '<p><strong>Nota fijada</strong> · ' + app.esc(lead.pinnedNote) + '</p>' : '') +
      '<div class="quick-actions">' + buttons + '<button type="button" class="btn btn-sm" data-action="detail" data-type="lead" data-id="' +
      app.esc(lead.id) + '">Abrir ficha</button></div></div>', (app.callQueueIndex + 1) + ' de ' + leads.length);
  }

  function handleContactosAction(action, target) {
    if (action === 'whatsapp-import-match') {
      const parsed = pendingWhatsAppImport;
      const candidate = contactCandidates(parsed || {}, true).find(item => item.type === target.dataset.type && item.record.id === target.dataset.id);
      if (!parsed || !candidate) {
        pendingWhatsAppImport = null;
        app.toast('No se encontró esa ficha. Importa de nuevo el chat.', 'bad');
        return true;
      }
      return mergeSharedTextIntoContact(candidate, parsed);
    }
    if (action === 'whatsapp-import-new-lead') {
      const parsed = pendingWhatsAppImport;
      pendingWhatsAppImport = null;
      if (parsed) openLeadDraft(parsed);
      return true;
    }
    if (action === 'whatsapp-reply' || action === 'whatsapp-copy-questions') {
      const message = target.dataset.message || '';
      if (!message) return true;
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(message).then(() => app.toast('Texto copiado. Pégalo en WhatsApp.', 'good')).catch(() => app.toast(message, 'good'));
      else app.toast(message, 'good');
      return true;
    }
    if (action === 'inbox-whatsapp-pair') {
      void pairWhatsApp(target);
      return true;
    }
    if (action === 'inbox-whatsapp-configure') {
      const panel = target.closest('#inbox-whatsapp');
      try {
        const url = new URL(panel.querySelector('[data-whatsapp-url]').value);
        const token = panel.querySelector('[data-whatsapp-token]').value.trim();
        if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
            url.pathname !== '/' || !/^[A-Za-z0-9_-]{32,128}$/.test(token)) throw new Error();
        relay = { url: url.origin, token };
        try { sessionStorage.setItem('gc-whatsapp-relay', JSON.stringify(relay)); } catch (_) {}
        app.render();
      } catch (_) {
        app.toast('Introduce la dirección HTTPS y la clave del conector.', 'bad');
      }
      return true;
    }
    if (action === 'inbox-whatsapp-connect') {
      void updateWhatsApp(true);
      return true;
    }
    if (action === 'inbox-whatsapp-send') {
      void sendWhatsApp(target);
      return true;
    }
    if (action === 'contact-snooze') {
      const lead = app.data.leads.find(item => item.id === target.dataset.id);
      if (!lead) return true;
      const date = new Date(app.today + 'T12:00:00');
      date.setDate(date.getDate() + 2);
      const nextDate = app.dateKey(date);
      if (app.commitChange(() => { lead.nextDate = nextDate; lead.updatedAt = app.nowIso(); })) {
        app.render();
        app.toast('Seguimiento movido al ' + app.dateFmt(nextDate) + '.', 'good');
      }
      return true;
    }
    if (action === 'queue-step') {
      app.callQueueIndex += Number(target.dataset.delta);
      app.render();
      return true;
    }
    if (action === 'queue-contact') {
      const type = target.dataset.type === 'client' ? 'client' : 'lead';
      const lead = (type === 'client' ? app.data.clients : app.data.leads).find(item => item.id === target.dataset.id);
      if (!lead) { event.preventDefault(); return true; }
      const start = lead.contactFrom;
      const end = lead.contactUntil;
      const time = new Date().toTimeString().slice(0, 5);
      const outside = start && end && (start < end ? time < start || time >= end : time >= end && time < start);
      if (outside && !confirm('El horario preferido es de ' + start + ' a ' + end + '. ¿Contactar de todos modos?')) {
        event.preventDefault();
        return true;
      }
      const channel = target.dataset.kind === 'WhatsApp' ? 'WhatsApp' : 'Llamada';
      const group = target.closest('[data-contact-group]');
      const message = channel === 'WhatsApp' && group ? (app.$('[data-contact-message]', group)?.value || '').trim() : '';
      if (channel === 'WhatsApp' && group) {
        const url = app.whatsappUrl(lead.phone, message);
        if (!url) { event.preventDefault(); return true; }
        target.href = url;
      }
      app.openActivityForm(type, lead.id, null, message, channel);
      return true;
    }
    return false;
  }

  return {
    handleContactosAction,
    parseSharedLead,
    receiveSharedText,
    contactActions,
    contactQueue,
    cqArc,
    cqDays,
    cqHeat,
    cqLastContact,
    cqReason,
    migrateInbox,
    renderCallQueue,
    renderContactQueue,
    renderInbox,
    saveInboxForm
  };
};
