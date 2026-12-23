(function () {
  'use strict';

  const CORE = window.GestionClientesCore;
  if (!CORE) throw new Error('No se pudo cargar el módulo principal de Gestión Clientes.');
  const KEY = 'gestion_clientes_data_v1';

  const COLLECTIONS = CORE.COLLECTIONS;
  const ACTIVITY_TYPES = ['Llamada', 'WhatsApp', 'Correo', 'Visita', 'Reunión', 'Nota'];

  const TITLES = { dashboard: 'Resumen', cola: 'Contactar hoy', myday: 'Mi día', agenda: 'Agenda', visits: 'Visitas', leads: 'Leads', clients: 'Clientes', works: 'Obras', tasks: 'Tareas', incidents: 'Incidencias', maintenance: 'Mantenimiento', checklists: 'Checklists', quotes: 'Presupuestos', finance: 'Facturas y gastos', documents: 'Documentos', reports: 'Informes', team: 'Equipo', settings: 'Ajustes' };
  const TASK_CATEGORIES = ['General', 'Incidencia', 'Mantenimiento', 'Checklist'];
  const STATUS = {
    lead: ['Nuevo', 'Contactado', 'Cualificado', 'Propuesta enviada', 'Ganado', 'Perdido'],
    work: ['Pendiente', 'Planificada', 'En curso', 'Pausada', 'Terminada', 'Entregada', 'Cancelada'],
    task: ['Pendiente', 'En curso', 'En espera', 'En revisión', 'Hecha', 'Cancelada'],
    quote: ['Borrador', 'Enviada', 'Aceptada', 'Rechazada', 'Vencida'],
    invoice: ['Borrador', 'Emitida', 'Parcial', 'Pagada', 'Vencida']
  };
  const $ = (s, root) => (root || document).querySelector(s);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const nowIso = () => new Date().toISOString();
  const dateKey = (d) => { const x = d || new Date(); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  let today = dateKey();
  const money = (v) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(Number(v) || 0);
  const parsedNumber = (v) => {
    let value = String(v == null ? '' : v).trim().replace(/[\s€]/g, '');
    if (!value) return null;
    if (!/^-?[\d.,]+$/.test(value)) return null;
    const comma = value.lastIndexOf(',');
    const dot = value.lastIndexOf('.');
    if (comma >= 0 && dot >= 0) value = comma > dot ? value.replace(/\./g, '').replace(',', '.') : value.replace(/,/g, '');
    else if (comma >= 0) value = value.replace(/,/g, '.');
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const num = (v) => parsedNumber(v) == null ? 0 : parsedNumber(v);
  const dateFmt = (v, options) => { if (!v) return '—'; const d = new Date(String(v).slice(0, 10) + 'T12:00:00'); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-ES', options || { day: '2-digit', month: 'short', year: 'numeric' }); };
  const safeHref = (value) => { try { const u = new URL(String(value || ''), location.href); return ['https:', 'http:', 'mailto:'].includes(u.protocol) ? u.href : '#'; } catch (_) { return '#'; } };
  const monthFmt = (v) => v ? new Date(v + '-01T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) : '';
  const optionHtml = (items, selected, emptyLabel) => '<option value="">' + esc(emptyLabel || 'Sin asignar') + '</option>' + items.map(x => '<option value="' + esc(x.id) + '"' + (String(x.id) === String(selected || '') ? ' selected' : '') + '>' + esc(x.name || x.title || 'Sin nombre') + '</option>').join('');
  const clone = (v) => JSON.parse(JSON.stringify(v));

  const emptyData = () => ({ version: 1, company: { name: '', taxId: '', phone: '', email: '', address: '', currency: 'EUR', taxName: 'IGIC', taxRate: 7, laborOfficialCost: '', laborHelperCost: '', owner: '', branding: normalizeBranding({}), quoteCatalog: [], coelcaCatalog: [] }, leads: [], clients: [], works: [], tasks: [], quotes: [], invoices: [], payments: [], expenses: [], events: [], documents: [], team: [], inbox: [], _meta: { deleted: {}, syncConflicts: [], resolvedConflicts: {} } });

  function normalize(input) {
    const source = input && typeof input === 'object' ? input : {};
    const out = emptyData();
    Object.assign(out.company, source.company && typeof source.company === 'object' ? source.company : {});
    out.company.branding = normalizeBranding(out.company.branding);
    out.company.quoteCatalog = Array.isArray(out.company.quoteCatalog) ? out.company.quoteCatalog.filter(item => item && item.description).map((item, index) => Object.assign({ id: 'personal-' + (index + 1), group: 'personal', personal: true, category: 'Otros', unit: 'ud', unitPrice: 0, defaultQuantity: 1, source: 'custom', sourceNote: 'Tarifa guardada por la empresa.' }, item)) : [];
    out.company.coelcaCatalog = Array.isArray(out.company.coelcaCatalog) ? out.company.coelcaCatalog.filter(item => item && item.description && num(item.unitCost) >= 0).map(item => Object.assign({ unit: 'ud', source: 'coelca', costBasis: 'net' }, item)) : [];
    // Migrate the old mainland IVA default to the general Canary Islands IGIC rate.
    if (!source.company || !source.company.taxName) {
      out.company.taxName = 'IGIC';
      if (source.company && num(source.company.taxRate) === 21) out.company.taxRate = 7;
    }
    COLLECTIONS.forEach(k => { out[k] = Array.isArray(source[k]) ? source[k].filter(x => x && x.id != null).map(x => Object.assign({}, x, { id: String(x.id) })) : []; });
    out.tasks.forEach(task => { if (!TASK_CATEGORIES.includes(task.category)) task.category = 'General'; });
    ['quotes', 'invoices'].forEach(k => out[k].forEach(item => {
      if (item.taxRate == null) item.taxRate = out.company.taxRate;
      if (!item.taxName) item.taxName = num(item.taxRate) === 21 ? 'Impuesto anterior' : out.company.taxName;
      if (item.status === 'Borrador' && num(item.taxRate) === 21 && (!source.company || !source.company.taxName)) {
        item.taxRate = out.company.taxRate;
        item.taxName = out.company.taxName;
      }
    }));
    out._meta = source._meta && typeof source._meta === 'object' ? source._meta : { deleted: {} };
    if (!out._meta.deleted) out._meta.deleted = {};
    if (!Array.isArray(out._meta.syncConflicts)) out._meta.syncConflicts = [];
    if (!out._meta.resolvedConflicts || typeof out._meta.resolvedConflicts !== 'object') out._meta.resolvedConflicts = {};
    return out;
  }

  let storageRecoveryRequired = false;
  let storageRecoveredFromBridge = false;
  const validStoredData = raw => {
    try { return CORE.inspectBackup(JSON.parse(raw)).valid; } catch (_) { return false; }
  };

  const bridgeKeys = new Set([KEY, KEY + '_owner', KEY + '_theme', KEY + '_reminders', KEY + '_reminders_shown', KEY + '_sync_base', KEY + '_replace_cloud_pending', KEY + '_cloud_at', 'gestion_clientes_inbox_v1']);

  const isBridgeKey = key => bridgeKeys.has(key) || String(key).startsWith('gestion-clientes.quote-draft.');

  function restoreBridgeStorage() {
    const bridge = window.AndroidBridge || window.GestionClientesDesktopBridge;
    if (!bridge || typeof bridge.getLocalStorageSnapshot !== 'function') return;
    try {
      const snapshot = JSON.parse(bridge.getLocalStorageSnapshot() || '{}');
      Object.keys(snapshot).forEach(key => {
        if (!isBridgeKey(key) || typeof snapshot[key] !== 'string') return;
        const current = localStorage.getItem(key);
        if (current === null && key !== KEY) localStorage.setItem(key, snapshot[key]);
        if (key === KEY && (!current || !validStoredData(current)) && validStoredData(snapshot[key])) {
          if (current) {
            try { localStorage.setItem(KEY + '_damaged_' + Date.now(), current); } catch (_) {}
          }
          localStorage.setItem(key, snapshot[key]);
          storageRecoveredFromBridge = true;
        }
      });
    } catch (_) {}
  }
  // Modules use live access to shared records, navigation and platform services.
  const shared = {
    get $() { return $; },
    get $$() { return $$; },
    get accountMismatch() { return accountMismatch; },
    get activitiesFor() { return activitiesFor; },
    get ACTIVITY_TYPES() { return ACTIVITY_TYPES; },
    get agendaMonth() { return agendaMonth; },
    set agendaMonth(value) { agendaMonth = value; },
    get amountEnd() { return amountEnd; },
    get assistantButton() { return assistantButton; },
    get attachmentContent() { return attachmentContent; },
    get badge() { return badge; },
    get brandIconCacheData() { return brandIconCacheData; },
    set brandIconCacheData(value) { brandIconCacheData = value; },
    get brandIconCacheKey() { return brandIconCacheKey; },
    set brandIconCacheKey(value) { brandIconCacheKey = value; },
    get brandIconDataUrl() { return brandIconDataUrl; },
    get brandLogoDraft() { return brandLogoDraft; },
    set brandLogoDraft(value) { brandLogoDraft = value; },
    get btn() { return btn; },
    get plural() { return plural; },
    get callQueueIndex() { return callQueueIndex; },
    set callQueueIndex(value) { callQueueIndex = value; },
    get canUseCloudData() { return canUseCloudData; },
    get card() { return card; },
    get clientArrivalMessage() { return clientArrivalMessage; },
    get clientName() { return clientName; },
    get clone() { return clone; },
    get cloudBusy() { return cloudBusy; },
    set cloudBusy(value) { cloudBusy = value; },
    get cloudEmailDraft() { return cloudEmailDraft; },
    set cloudEmailDraft(value) { cloudEmailDraft = value; },
    get cloudProblem() { return cloudProblem; },
    set cloudProblem(value) { cloudProblem = value; },
    get cloudRaceRetryCount() { return cloudRaceRetryCount; },
    set cloudRaceRetryCount(value) { cloudRaceRetryCount = value; },
    get cloudRefreshPending() { return cloudRefreshPending; },
    set cloudRefreshPending(value) { cloudRefreshPending = value; },
    get cloudSyncPending() { return cloudSyncPending; },
    set cloudSyncPending(value) { cloudSyncPending = value; },
    get cloudSyncPendingForce() { return cloudSyncPendingForce; },
    set cloudSyncPendingForce(value) { cloudSyncPendingForce = value; },
    get cloudUser() { return cloudUser; },
    set cloudUser(value) { cloudUser = value; },
    get COLLECTIONS() { return COLLECTIONS; },
    get commitChange() { return commitChange; },
    get confirmQuoteReview() { return confirmQuoteReview; },
    get CONTACT_FIELDS() { return CONTACT_FIELDS; },
    get CORE() { return CORE; },
    get csvEscape() { return csvEscape; },
    get data() { return data; },
    set data(value) { data = value; },
    get dateFmt() { return dateFmt; },
    get dateKey() { return dateKey; },
    get defaultProbability() { return defaultProbability; },
    get directionsUrl() { return directionsUrl; },
    get download() { return download; },
    get empty() { return empty; },
    get esc() { return esc; },
    get FIELDS() { return FIELDS; },
    get formFieldsMarkup() { return formFieldsMarkup; },
    get grafcanViewerUrl() { return grafcanViewerUrl; },
    get header() { return header; },
    get islandFilter() { return islandFilter; },
    get islandOptions() { return islandOptions; },
    get isTaskOpen() { return isTaskOpen; },
    get KEY() { return KEY; },
    get kpi() { return kpi; },
    get LEAD_TEMPERATURES() { return LEAD_TEMPERATURES; },
    get mirrorBridgeStorage() { return mirrorBridgeStorage; },
    get money() { return money; },
    get monthFmt() { return monthFmt; },
    get monthName() { return monthName; },
    get myDayDate() { return myDayDate; },
    set myDayDate(value) { myDayDate = value; },
    get newBtn() { return newBtn; },
    get normalize() { return normalize; },
    get normalizeBranding() { return normalizeBranding; },
    get normalizeSearchText() { return normalizeSearchText; },
    get nowIso() { return nowIso; },
    get num() { return num; },
    get openActivityForm() { return openActivityForm; },
    get openForm() { return openForm; },
    get outstanding() { return outstanding; },
    get parsedNumber() { return parsedNumber; },
    get phoneDigits() { return phoneDigits; },
    get prepareCloudAttachments() { return prepareCloudAttachments; },
    get printPage() { return printPage; },
    get queueReminderRefresh() { return queueReminderRefresh; },
    get quoteBase() { return quoteBase; },
    get quoteLineTotal() { return quoteLineTotal; },
    get quoteProfitStats() { return quoteProfitStats; },
    get render() { return render; },
    get renderCallQueue() { return renderCallQueue; },
    get renderDetail() { return renderDetail; },
    get renderListRow() { return renderListRow; },
    get replaceCloudOnNextSync() { return replaceCloudOnNextSync; },
    set replaceCloudOnNextSync(value) { replaceCloudOnNextSync = value; },
    get roundMoney() { return roundMoney; },
    get row() { return row; },
    get safeHref() { return safeHref; },
    get sameLinkedValue() { return sameLinkedValue; },
    get save() { return save; },
    get saveEntity() { return saveEntity; },
    get searchText() { return searchText; },
    get selected() { return selected; },
    get settingsField() { return settingsField; },
    get setView() { return setView; },
    get siteAddress() { return siteAddress; },
    get siteCoordinates() { return siteCoordinates; },
    get siteIsland() { return siteIsland; },
    get solarNumber() { return solarNumber; },
    get STATUS() { return STATUS; },
    get storageRecoveryRequired() { return storageRecoveryRequired; },
    get cloudAuth() { return cloudAuth; },
    set cloudAuth(value) { cloudAuth = value; },
    get syncLinkedFields() { return syncLinkedFields; },
    get syncQuoteRelatedData() { return syncQuoteRelatedData; },
    get taxAmount() { return taxAmount; },
    get teamName() { return teamName; },
    get TITLES() { return TITLES; },
    get toast() { return toast; },
    get toBase64Utf8() { return toBase64Utf8; },
    get today() { return today; },
    set today(value) { today = value; },
    get total() { return total; },
    get TYPE_COLLECTION() { return TYPE_COLLECTION; },
    get uid() { return uid; },
    get view() { return view; },
    get whatsappUrl() { return whatsappUrl; },
    get workName() { return workName; },
  };
  const {
    handlePresupuestosAction,
    confirmQuoteReview,
    importCoelcaCostFile,
    monthName,
    quoteActualCostMarkup,
    quoteBase,
    quoteBreakdown,
    quoteDefaultUnit,
    quoteDraftKey,
    quoteEditorMarkup,
    quoteFormMarkup,
    quoteItemsForForm,
    quoteItemsFromForm,
    quoteLineTotal,
    quoteMaterialsMarkup,
    quotePowerForWork,
    quoteProfitStats,
    quoteProfitSummaryMarkup,
    quoteRevisionMarkup,
    quoteSnapshot,
    renderCoelcaCostSettings,
    renderQuoteCatalog,
    roundMoney,
    solarNumber,
    syncQuoteRelatedData,
    updateQuoteProfitSummary,
    updateQuoteShareModal,
    updateQuoteTotals,
    wireQuoteDraft
  } = window.GestionClientesModules["presupuestos"](shared);
  const {
    handleFacturasAction,
    outstanding,
    paidFor,
    renderFinance,
    renderReports,
    taxAmount,
    total
  } = window.GestionClientesModules["facturas"](shared);
  const {
    handleDocumentosClienteAction,
    documentBrandMarkup,
    printPage
  } = window.GestionClientesModules["documentos-cliente"](shared);
  const {
    handleDocumentosAction,
    attachmentContent,
    attachmentForm,
    attachmentImageUrl,
    documentAction,
    portableBackupData,
    prepareCloudAttachments,
    saveDocumentForm
  } = window.GestionClientesModules["documentos"](shared);
  const {
    startCloudSync,
    handleNubeAction,
    accountMismatch,
    canUseCloudData,
    cloudLogin,
    initCloud,
    renderSyncConflictsPanel,
    syncCloud
  } = window.GestionClientesModules["nube"](shared);
  const {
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
  } = window.GestionClientesModules["clientes-obras"](shared);
  const {
    handleUbicacionesAction,
    CANARY_ISLANDS,
    directionsUrl,
    grafcanViewerUrl,
    importSolarResult,
    renderLocationPanel,
    renderSolarStudyPanel,
    saveSolarConfiguration,
    siteAddress,
    siteCoordinates,
    siteIsland
  } = window.GestionClientesModules["ubicaciones"](shared);
  const {
    handleEntregasAction,
    deliveryPanel
  } = window.GestionClientesModules["entregas"](shared);
  const {
    handleAsistenteAction,
    assistantButton
  } = window.GestionClientesModules["asistente"](shared);
  const {
    handleContactosAction,
    inboxPending,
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
  } = window.GestionClientesModules["contactos"](shared);
  const {
    handleAparienciaAction,
    BRAND_PALETTES,
    applyBranding,
    brandIconDataUrl,
    normalizeBranding,
    readBrandingDraft,
    readImageAsBrandLogo,
    renderBrandSettings,
    updateBrandingPreview
  } = window.GestionClientesModules["apariencia"](shared);

  restoreBridgeStorage();
  let data = load();
  let view = storageRecoveryRequired ? 'settings' : (new URLSearchParams(location.search).get('recordatorios') === '1' ? 'myday' : 'dashboard');
  let searchText = '';
  let filterValue = 'all';
  let cloudAuth = null;
  let cloudUser = null;
  let cloudProblem = '';
  let cloudEmailDraft = '';
  let syncTimer = null;
  let cloudBusy = false;
  let cloudSyncPending = false;
  let cloudSyncPendingForce = false;
  let cloudRaceRetryCount = 0;
  let cloudRefreshPending = false;
  let replaceCloudOnNextSync = false;
  try { replaceCloudOnNextSync = localStorage.getItem(KEY + '_replace_cloud_pending') === '1'; } catch (_) {}
  let saveRequestSequence = 0;
  let downloadQueue = Promise.resolve();
  const pendingNativeSaves = new Map();
  let settingsTab = storageRecoveryRequired ? 'datos' : 'empresa';
  let agendaMonth = today.slice(0, 7);
  let myDayDate = today;
  let islandFilter = 'all';
  let brandLogoDraft = '';
  let brandIconCacheKey = '';
  let brandIconCacheData = '';
  const defaultViewMode = window.matchMedia?.('(max-width:740px)').matches ? 'list' : 'board';
  const viewModes = { leads: defaultViewMode, works: defaultViewMode, tasks: defaultViewMode };
  let activeDrag = null;
  let touchDrag = null;
  let suppressKanbanClickUntil = 0;

  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); }
    catch (err) {
      storageRecoveryRequired = true;
      console.error('No se puede leer el almacenamiento local de Gestión Clientes.', err);
      return emptyData();
    }
    if (!raw) return emptyData();
    if (!validStoredData(raw)) {
      try { localStorage.setItem(KEY + '_damaged_' + Date.now(), raw); } catch (_) {}
      storageRecoveryRequired = true;
      console.error('Los datos locales no tienen el formato esperado. Se han conservado para recuperación.');
      return emptyData();
    }
    try {
      return normalize(JSON.parse(raw));
    } catch (err) {
      console.error('No se pudieron cargar los datos locales de Gestión Clientes.', err);
      storageRecoveryRequired = true;
      return emptyData();
    }
  }

  function save(scheduleSync) {
    if (storageRecoveryRequired) {
      toast('No se han guardado cambios porque los datos locales necesitan recuperación. Restaura una copia válida primero.', 'bad');
      return false;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      mirrorBridgeStorage();
      queueReminderRefresh();
      $('#sync-label').textContent = 'Guardado en este dispositivo';
      $('#sync-pill').dataset.state = 'local';
      if (scheduleSync !== false && cloudUser) {
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => syncCloud(false), 900);
      }
      return true;
    } catch (err) {
      toast('No se pudieron guardar los cambios. Libera espacio o exporta una copia.', 'bad');
      return false;
    }
  }

  function commitChange(mutate) {
    const previous = clone(data);
    mutate();
    if (save()) return true;
    data = previous;
    return false;
  }

  function mirrorBridgeStorage() {
    const snapshot = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (isBridgeKey(key)) snapshot[key] = localStorage.getItem(key);
      }
      const serialized = JSON.stringify(snapshot);
      if (window.AndroidBridge && typeof window.AndroidBridge.saveLocalStorage === 'function') window.AndroidBridge.saveLocalStorage(serialized);
      if (window.GestionClientesDesktopBridge && typeof window.GestionClientesDesktopBridge.saveLocalStorage === 'function') window.GestionClientesDesktopBridge.saveLocalStorage(serialized);
    } catch (_) {}
  }

  function toast(message, kind) {
    const node = document.createElement('div');
    node.className = 'toast ' + (kind || '');
    node.textContent = message;
    $('#toast-root').appendChild(node);
    setTimeout(() => node.remove(), 3400);
  }

  function updateNavigationState() {
    const brandSettingsOpen = view === 'settings' && settingsTab === 'marca';
    $$('.nav-item').forEach(button => button.classList.toggle('active', brandSettingsOpen
      ? button.dataset.action === 'settings-tab' && button.dataset.tab === 'marca'
      : button.dataset.view === view));
    const tabs = $$('.bottom-nav [data-view]');
    tabs.forEach(button => {
      if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  }

  function setView(next) {
    view = next;
    searchText = '';
    filterValue = 'all';
    islandFilter = 'all';
    if (next === 'myday') myDayDate = today;
    closeGlobalSearch(true);
    updateNavigationState();
    $('#crumb-title').textContent = TITLES[view] || 'Resumen';
    $('#sidebar').classList.remove('open');
    render();
  }
  function applyTheme() {
    const theme = localStorage.getItem(KEY + '_theme') === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    const themeColor = $('meta[name="theme-color"]');
    if (themeColor) themeColor.content = normalizeBranding(data.company.branding).primaryColor;
    const toggle = $('#theme-toggle');
    if (toggle) {
      const nextTheme = theme === 'dark' ? 'claro' : 'oscuro';
      toggle.textContent = theme === 'dark' ? '☼' : '☾';
      toggle.setAttribute('aria-label', 'Activar modo ' + nextTheme);
      toggle.title = 'Activar modo ' + nextTheme;
    }
  }
  function toggleTheme() {
    localStorage.setItem(KEY + '_theme', document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
    applyTheme();
  }
  function normalizeSearchText(value) {
    return String(value == null ? '' : value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
  }
  function globalSearchMatches(query) {
    const types = [
      ['lead', 'Lead', data.leads], ['client', 'Cliente', data.clients], ['work', 'Obra', data.works],
      ['task', 'Tarea', data.tasks], ['quote', 'Presupuesto', data.quotes], ['invoice', 'Factura', data.invoices],
      ['document', 'Documento', data.documents]
    ];
    const q = normalizeSearchText(query);
    return types.flatMap(([type, label, rows]) => rows.map(item => {
      const title = item.name || item.company || item.title || item.number || item.kind || 'Sin título';
      const relation = [clientName(item.clientId), workName(item.workId)].filter(Boolean).join(' · ');
      const detail = type === 'lead' ? [item.company, item.phone, item.email, item.stage].filter(Boolean).join(' · ')
        : type === 'client' ? [item.company, item.phone, item.email].filter(Boolean).join(' · ')
        : type === 'work' ? [clientName(item.clientId), item.status, item.address].filter(Boolean).join(' · ')
        : type === 'task' ? [relation, item.status, item.due ? dateFmt(item.due) : ''].filter(Boolean).join(' · ')
        : type === 'quote' || type === 'invoice' ? [relation, item.status, item.number].filter(Boolean).join(' · ')
        : [relation, item.kind].filter(Boolean).join(' · ');
      const history = ['lead', 'client', 'work'].includes(type) ? activitiesFor(type, item) : [];
      const conversation = history.find(activity => normalizeSearchText(activity.summary).includes(q));
      const haystack = normalizeSearchText(JSON.stringify(item) + ' ' + relation);

      if (!haystack.includes(q) && !conversation) return null;
      const titleMatch = normalizeSearchText(title);
      const rank = titleMatch === q ? 0 : titleMatch.startsWith(q) ? 1 : titleMatch.includes(q) ? 2 : 3;
      return { type, label, item, title, detail: conversation ? String(conversation.summary).slice(0, 130) : detail, rank };
    })).filter(Boolean).sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title, 'es')).slice(0, 7);
  }
  function renderGlobalSearch(query) {
    const input = $('#global-search-input');
    const results = $('#global-search-results');
    if (!input || !results) return;
    const value = String(query || '').trim();
    if (!value) {
      results.innerHTML = '<div class="global-search-empty">Busca un nombre, teléfono o palabra de una conversación.</div>';
      results.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      return;
    }
    const matches = globalSearchMatches(value);
    results.innerHTML = matches.length ? matches.map(result => '<button type="button" role="option" class="global-search-result" data-action="detail" data-type="' + result.type + '" data-id="' + esc(result.item.id) + '"><span class="global-result-mark" aria-hidden="true">' + esc(result.label.slice(0, 1)) + '</span><span class="global-result-copy"><strong>' + esc(result.title) + '</strong><small>' + esc(result.label + (result.detail ? ' · ' + result.detail : '')) + '</small></span><span class="global-result-arrow" aria-hidden="true">↵</span></button>').join('') : '<div class="global-search-empty">No hay resultados para «' + esc(value) + '».</div>';
    results.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }
  function closeGlobalSearch(clear) {
    const input = $('#global-search-input');
    const results = $('#global-search-results');
    if (clear && input) input.value = '';
    if (results) results.hidden = true;
    if (input) input.setAttribute('aria-expanded', 'false');
  }
  function $$(s, root) { return Array.from((root || document).querySelectorAll(s)); }
  function clientName(id) { const x = data.clients.find(r => r.id === id); return x ? (x.company || x.name) : ''; }
  function workName(id) { const x = data.works.find(r => r.id === id); return x ? x.name : ''; }
  function teamName(id) { const x = data.team.find(r => r.id === id); return x ? x.name : ''; }

  function phoneDigits(value) {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.length === 9) digits = '34' + digits;
    return digits;
  }
  function whatsappUrl(phone, message) {
    const digits = phoneDigits(phone);
    return digits.length >= 11 ? 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message) : '';
  }
  function clientArrivalMessage(client, work, address) {
    const recipient = client && (client.name || client.company) || 'buenos días';
    const destination = work && work.name || address || 'la obra';
    return 'Hola ' + recipient + ', voy de camino a ' + destination + (address && work && work.name ? ' (' + address + ')' : '') + '. Te aviso si cambia la hora. · ' + (data.company.name || 'Tu empresa');
  }

  function statusClass(status) {
    const s = String(status || '').toLowerCase();
    if (/ganado|terminada|hecha|pagada|aceptada/.test(s)) return 'green';
    if (/curso|enviada|emitida|parcial|cualificado/.test(s)) return 'blue';
    if (/vencid|perdid|cancelad|rechazad|pausad/.test(s)) return 'red';
    if (/propuesta|contactado|planific|borrador|espera|revisión|revision/.test(s)) return 'yellow';
    if (/nuevo|pendiente/.test(s)) return 'lime';
    return '';
  }

  function badge(status) { return '<span class="badge ' + statusClass(status) + '">' + esc(status || 'Sin estado') + '</span>'; }
  function selected(arr, id, empty) {
    const found = arr.find(x => String(x.id) === String(id));
    return found ? (found.company || found.name || found.title) : (empty || 'Sin asignar');
  }
  function personOption() { return data.team.filter(x => x.active !== false).map(x => ({ id: x.id, name: x.name })); }

  function render() {
    cloudRefreshPending = false;
    applyBranding();
    document.title = (normalizeBranding(data.company.branding).appName || data.company.name || 'Gestión Clientes') + ' · ' + (TITLES[view] || 'Gestión');
    $('#company-name-side').textContent = data.company.name || 'Mi empresa';
    $('#user-name-side').textContent = data.company.owner || 'Tu perfil';
    const initials = (data.company.owner || data.company.name || 'GC').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
    $('#user-avatar').textContent = initials;
    $('#user-avatar-top').textContent = initials;
    $('#today-label').textContent = new Date().toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
    const overdue = data.tasks.filter(t => isTaskOpen(t) && t.due && t.due < today).length;
    const leadsDue = data.leads.filter(l => l.stage !== 'Ganado' && l.stage !== 'Perdido' && l.nextDate && l.nextDate <= today).length;
    const todayCount = data.tasks.filter(t => isTaskOpen(t) && t.due === today).length + data.events.filter(e => isEventOpen(e) && e.date === today).length + data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage) && l.nextDate === today).length;
    const incidentsDue = data.tasks.filter(t => t.category === 'Incidencia' && isTaskOpen(t)).length;
    const visitsDue = data.events.filter(e => isEventOpen(e) && e.kind === 'Visita de obra' && e.date >= today).length;
    $('#tasks-count').textContent = overdue ? String(overdue) : '';
    $('#leads-count').textContent = leadsDue ? String(leadsDue) : '';
    $('#agenda-count').textContent = String(upcomingCount() || '');
    $('#myday-count').textContent = String(todayCount || '');
    const queue = contactQueue();
    $('#cola-count').textContent = String(queue.length || '');
    $('#cola-count-tab').textContent = String(queue.length || '');
    const pendingReplies = String(inboxPending() || '');
    $('#inbox-count').textContent = pendingReplies;
    $('#inbox-count-tab').textContent = pendingReplies;
    $('#incidents-count').textContent = String(incidentsDue || '');
    $('#visits-count').textContent = String(visitsDue || '');
    const root = $('#view-root');
    root.innerHTML = view === 'dashboard' ? renderDashboard(queue)
      : view === 'inbox' ? renderInbox()
      : view === 'cola' ? renderContactQueue(queue)
      : view === 'myday' ? renderMyDay()
      : view === 'agenda' ? renderAgenda()
      : view === 'visits' ? renderVisits()
      : view === 'team' ? renderTeam()
      : ['incidents', 'maintenance', 'checklists'].includes(view) ? renderTaskCategory(view)
      : view === 'settings' ? renderSettings()
      : view === 'reports' ? renderReports()
      : view === 'finance' ? renderFinance()
      : view === 'documents' ? renderListView('documents')
      : renderListView(view);
    if (view === 'settings' && settingsTab === 'marca') updateBrandingPreview();
  }

  function header(eyebrow, title, sub, actions) {
    return '<div class="page-head"><div><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' + esc(title) + '</h1>' + (sub ? '<p class="page-sub">' + esc(sub) + '</p>' : '') + '</div><div class="head-actions">' + (actions || '') + '</div></div>';
  }
  function plural(count, one, many) { return count + ' ' + (count === 1 ? one : many); }
  function btn(label, action, type, extra) {
    return '<button class="btn ' + (type || '') + '" data-action="' + esc(action) + '"' + (extra || '') + '>' + label + '</button>';
  }
  function newBtn(type, label, attributes) { return btn('<span>＋</span>' + esc(label), 'new', 'btn-primary', ' data-type="' + type + '"' + (attributes || '')); }
  function empty(title, copy, type, label, attributes) {
    return '<div class="empty"><strong>' + esc(title) + '</strong>' + esc(copy) + (type ? newBtn(type, label || 'Crear primero', attributes) : '') + '</div>';
  }
  function card(title, content, sub, action) {
    return '<section class="card"><div class="card-head"><div><h2>' + esc(title) + '</h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>' + (action || '') + '</div>' + content + '</section>';
  }
  function row(title, sub, status, end, actionType, actionId, kind) {
    return '<div class="row-item" data-action="detail" data-type="' + esc(kind || '') + '" data-id="' + esc(actionId || '') + '"><div class="row-main"><div class="row-title">' + esc(title) + (status ? badge(status) : '') + '</div><div class="row-sub">' + esc(sub || '') + '</div></div><div class="row-end">' + (end || '') + '</div></div>';
  }
  function amountEnd(value, date) { return '<div><div class="row-amount">' + esc(money(value)) + '</div><div class="row-date">' + esc(date || '') + '</div></div>'; }

  function renderWorkProgress(works) {
    const points = 12;
    const count = works.length;
    const filled = Math.min(points, count);
    const dots = Array.from({ length: points }, (_, index) => {
      const angle = Math.PI * (1 - (index + 1) / (points + 1));
      const x = (120 + 100 * Math.cos(angle)).toFixed(1);
      const y = (120 - 100 * Math.sin(angle)).toFixed(1);
      return '<circle class="cq-dot work-progress-dot' + (index < filled ? ' is-filled' : '') + '" cx="' + x + '" cy="' + y + '" r="5.5" aria-hidden="true"/>';
    }).join('');
    const label = count + (count === 1 ? ' obra' : ' obras') + (count > points ? ' · objetivo visual completo' : ' de ' + points);
    return '<div class="cmd-work-progress" role="img" aria-label="' + esc(count + ' obras registradas; ' + filled + ' de ' + points + ' puntos completados') + '"><svg class="cq-arc" viewBox="0 0 240 132" aria-hidden="true"><path class="cq-arc-track" d="M20 120A100 100 0 0 1 220 120"/><line class="cq-horizon" x1="4" y1="120" x2="236" y2="120"/>' + dots + '</svg><span>' + esc(label) + '</span></div>';
  }

  function renderDashboard(queue = contactQueue()) {
    const activeWorks = data.works.filter(w => w.status === 'En curso').length;
    const openLeads = data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage));
    const weighted = openLeads.reduce((sum, l) => sum + num(l.value) * (Number(l.probability || defaultProbability(l.stage)) / 100), 0);
    const outstandingTotal = data.invoices.reduce((s, i) => s + outstanding(i), 0);
    const dueTasks = data.tasks.filter(t => isTaskOpen(t) && t.due).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
    const workRows = data.works.filter(w => !['Terminada', 'Entregada', 'Cancelada'].includes(w.status)).sort((a, b) => (a.end || '9999').localeCompare(b.end || '9999')).slice(0, 4);
    const onboarding = CORE.onboardingChecklist(data.company, data.leads, data.clients, data.works);
    const nextSetupStep = onboarding.nextStep;
    const setupCopy = {
      company: ['Completa los datos de tu empresa', 'Añade la información de empresa para personalizar presupuestos y facturas.'],
      contact: ['Empieza con un contacto', 'Registra un lead o cliente para organizar sus obras, visitas y presupuestos.'],
      work: ['Organiza tu primera obra', 'Crea una obra para planificar sus tareas, visitas y fechas de ejecución.']
    };
    const setupActions = nextSetupStep === 'company'
      ? btn('Configurar empresa', 'settings-tab', 'btn-primary', ' data-tab="empresa"')
      : nextSetupStep === 'contact'
        ? newBtn('lead', 'Crear lead') + btn('＋ Nuevo cliente', 'new', '', ' data-type="client"')
        : nextSetupStep === 'work' ? newBtn('work', 'Crear obra') : '';
    const setup = nextSetupStep ? '<section class="setup-card" aria-label="Puesta en marcha"><div class="setup-copy"><p class="eyebrow">INICIO RÁPIDO · ' + onboarding.completed + ' DE ' + onboarding.total + ' PASOS</p><h2>' + esc(setupCopy[nextSetupStep][0]) + '</h2><p>' + esc(setupCopy[nextSetupStep][1]) + '</p></div><div class="setup-steps" role="list">' + onboarding.steps.map((step, index) => '<span class="setup-step" role="listitem" data-state="' + (step.complete ? 'complete' : step.id === nextSetupStep ? 'next' : 'pending') + '"><span class="setup-step-mark" aria-hidden="true">' + (step.complete ? '✓' : String(index + 1)) + '</span>' + esc(step.label) + '</span>').join('') + '</div><div class="setup-actions">' + setupActions + '</div></section>' : '';
    const weekAhead = new Date(today + 'T12:00:00');
    weekAhead.setDate(weekAhead.getDate() + 7);
    const weekAheadKey = dateKey(weekAhead);
    const attn = renderAttention(weekAheadKey);
    const hr = new Date().getHours(); const greet = hr < 13 ? 'Buenos días' : hr < 21 ? 'Buenas tardes' : 'Buenas noches';
    const who = (data.company.owner || '').trim().split(/\s+/)[0] || data.company.name || '';
    const overdueN = data.tasks.filter(t => isTaskOpen(t) && t.due && t.due < today).length;
    const hero = '<section class="cmd-hero"><div class="cmd-copy"><p class="eyebrow">' + esc(new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })) + '</p><h1>' + greet + (who ? ', <span>' + esc(who) + '</span>' : '') + '</h1><p class="cmd-lead">' + (queue.length ? '<b>' + queue.length + '</b> ' + (queue.length === 1 ? 'contacto espera' : 'contactos esperan') + ' tu llamada' : 'No tienes contactos pendientes') + (overdueN ? ' · <b class="bad">' + overdueN + '</b> ' + (overdueN === 1 ? 'tarea vencida' : 'tareas vencidas') : '') + '.</p><div class="cmd-actions"><button class="btn btn-primary" data-view="cola">Contactar hoy</button>' + btn('＋ Lead', 'new', '', ' data-type="lead"') + btn('＋ Cliente', 'new', '', ' data-type="client"') + btn('＋ Presupuesto', 'new', '', ' data-type="quote"') + btn('＋ Tarea', 'new', '', ' data-type="task"') + btn('＋ Obra', 'new', '', ' data-type="work"') + '</div></div><div class="cmd-sun">' + renderWorkProgress(data.works) + '<small class="cmd-queue-count">' + queue.length + (queue.length === 1 ? ' contacto en cola' : ' contactos en cola') + '</small></div></section>';
    const kp = (label, val, sub, tone) => '<div class="cmd-kpi ' + tone + '"><span>' + esc(label) + '</span><strong>' + esc(String(val)) + '</strong><small>' + esc(sub) + '</small></div>';
    const kpis = '<div class="cmd-kpis">' + kp('Valor ponderado', money(weighted), plural(openLeads.length, 'oportunidad abierta', 'oportunidades abiertas'), 'sun') + kp('Obras activas', activeWorks, plural(data.works.length, 'registrada', 'registradas'), 'sea') + kp('Pendiente de cobro', money(outstandingTotal), plural(data.invoices.filter(i => outstanding(i) > 0).length, 'factura abierta', 'facturas abiertas'), 'coral') + kp('Tareas abiertas', data.tasks.filter(t => isTaskOpen(t)).length, plural(overdueN, 'vencida', 'vencidas'), 'violet') + '</div>';
    const stageSum = (st) => data.leads.filter(l => l.stage === st).reduce((a, l) => a + num(l.value), 0);
    const maxSum = Math.max(1, ...STATUS.lead.slice(0, 5).map(stageSum));
    const funnel = '<div class="cmd-funnel">' + STATUS.lead.slice(0, 5).map((st, k) => { const n = data.leads.filter(l => l.stage === st).length; return '<div class="cmd-fn"><div class="cmd-fn-top"><span>' + esc(st) + '</span><b>' + n + '</b></div><div class="cmd-fn-bar"><i class="s' + k + '" style="width:' + Math.max(n ? 6 : 0, Math.round(stageSum(st) / maxSum * 100)) + '%"></i></div><small>' + esc(money(stageSum(st))) + '</small></div>'; }).join('') + '</div>';
    const queueMini = queue.length ? '<div class="cmd-mini">' + queue.slice(0, 3).map(entry =>
      '<div class="cmd-q ' + cqHeat(entry) + '" data-contact-group><div><strong>' +
      esc(entry.lead.name || entry.lead.company) + '</strong><small>' +
      esc(entry.lead.stage + ' · ' + cqReason(entry)) + '</small></div>' +
      contactActions('lead', entry.lead, entry.idle, false) + '</div>').join('') +
      '</div>' : '<p class="muted">Sin contactos pendientes.</p>';
    const works3 = workRows.slice(0, 4).map(w => '<button class="cmd-w" data-action="detail" data-type="work" data-id="' + esc(w.id) + '"><div class="cmd-w-top"><strong>' + esc(w.name) + '</strong><span>' + (num(w.progress) || 0) + '%</span></div><div class="cmd-fn-bar"><i class="s1" style="width:' + (num(w.progress) || 0) + '%"></i></div><small>' + esc(w.status + (w.end ? ' · entrega ' + dateFmt(w.end) : '')) + '</small></button>').join('') || '<p class="muted">Aún no hay obras en marcha.</p>';
    const upcomingPayments = data.invoices.filter(invoice =>
      invoice.due >= today && invoice.due <= weekAheadKey && outstanding(invoice) > 0);
    const upcomingTotal = upcomingPayments.reduce((total, invoice) => total + outstanding(invoice), 0);
    const upcomingSummary = upcomingPayments.length
      ? money(upcomingTotal) + ' por vencer hasta el ' + dateFmt(weekAheadKey)
      : 'Sin vencimientos en los próximos siete días';
    const inv3 = data.invoices.filter(i => outstanding(i) > 0).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 3).map(i => '<button class="cmd-inv ' + (i.due && i.due < today ? 'late' : '') + '" data-action="detail" data-type="invoice" data-id="' + esc(i.id) + '"><span>' + esc(i.title || i.number) + '<small>' + (i.due ? (i.due < today ? 'vencida ' : 'vence ') + esc(dateFmt(i.due)) : 'sin fecha') + '</small></span><b>' + esc(money(outstanding(i))) + '</b></button>').join('') || '<p class="muted">No hay cobros pendientes.</p>';
    const tasksContent = dueTasks.length ? '<div class="list">' + dueTasks.map(t => row(t.title, (workName(t.workId) || selected(data.clients, t.clientId) || 'Sin obra asignada') + ' · vence ' + dateFmt(t.due), t.status, '<span class="row-date">' + esc(dateFmt(t.due, { day: '2-digit', month: 'short' })) + '</span>', '', t.id, 'task')).join('') + '</div>' : empty('Sin tareas próximas', 'Crea tareas y asígnalas a una obra para tenerlas a mano.', 'task', 'Crear tarea');
    const cdates = {};
    const seen = new Set();
    for (const record of [...data.leads, ...data.clients, ...data.works]) {
      for (const activity of record.activityLog || []) {
        if (!activity.id || !activity.date || activity.kind === 'Nota' || seen.has(activity.id)) continue;
        seen.add(activity.id);
        cdates[activity.date] = (cdates[activity.date] || 0) + 1;
      }
    }
    const dayN = (n) => { const d = new Date(today + 'T12:00:00'); d.setDate(d.getDate() - n); return dateKey(d); };
    const series = Array.from({ length: 14 }, (_, k) => ({ d: dayN(13 - k), n: cdates[dayN(13 - k)] || 0 }));
    const wk1 = series.slice(7).reduce((t, x) => t + x.n, 0), wk0 = series.slice(0, 7).reduce((t, x) => t + x.n, 0);
    let streak = 0; for (let k = cdates[today] ? 0 : 1; cdates[dayN(k)]; k++) streak++;
    const smax = Math.max(1, ...series.map(x => x.n));
    const diff = wk1 - wk0;
    const rhythm = '<div class="cmd-rh"><div class="cmd-rh-stats"><div><strong>' + wk1 + '</strong><span>contactos esta semana</span></div><div><strong class="' + (diff >= 0 ? 'up' : 'down') + '">' + (diff >= 0 ? '+' : '') + diff + '</strong><span>frente a la semana anterior</span></div><div><strong class="sunc">' + streak + '</strong><span>' + (streak === 1 ? 'día seguido' : 'días seguidos') + ' contactando</span></div></div><div class="cmd-bars" role="img" aria-label="Contactos registrados en los últimos 14 días">' + series.map(x => '<i class="' + (x.d === today ? 'now' : '') + '" style="height:' + Math.max(6, Math.round(x.n / smax * 100)) + '%" title="' + esc(dateFmt(x.d) + ': ' + x.n) + '"></i>').join('') + '</div></div>';
    const activityCard = renderRecentActivity();
    return setup + hero + kpis + '<div class="cmd-grid"><div class="cmd-a">' + card('Contactar hoy', queueMini, 'Los más urgentes de tu cola', '<button class="text-link" data-view="cola">Ver todos →</button>') + '</div><div class="cmd-b">' + card('Embudo comercial', funnel, 'Valor por etapa', '<button class="text-link" data-view="leads">Abrir CRM →</button>') + '</div><div class="cmd-c">' + attn + '</div><div class="cmd-d">' + card('Obras en marcha', '<div class="cmd-ws">' + works3 + '</div>', 'Por fecha de entrega', '<button class="text-link" data-view="works">Ver obras →</button>') + '</div><div class="cmd-e">' + card('Cobros pendientes', '<div class="cmd-invs">' + inv3 + '</div>', upcomingSummary, '<button class="text-link" data-view="finance">Facturas →</button>') + '</div><div class="cmd-f">' + card('Tareas por vencer', tasksContent, 'Próximas fechas', '<button class="text-link" data-view="tasks">Tareas →</button>') + '</div><div class="cmd-g">' + activityCard + '</div><div class="cmd-h">' + card('Ritmo de contacto', rhythm, 'Últimos 14 días', '<button class="text-link" data-view="cola">Contactar →</button>') + '</div></div>';
  }

  function renderAttention(weekAheadKey) {
    const tasks = data.tasks.filter(t => isTaskOpen(t) && t.due && t.due <= today).map(t => ({ type: 'task', id: t.id, rank: t.due, title: t.title, detail: (t.due < today ? 'Tarea vencida' : 'Tarea para hoy') + ' · ' + (workName(t.workId) || selected(data.clients, t.clientId) || 'Sin obra') }));
    const leads = data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage) && l.nextDate && l.nextDate <= today).map(l => ({ type: 'lead', id: l.id, rank: l.nextDate, title: l.name || l.company || 'Seguimiento comercial', detail: (l.nextDate < today ? 'Seguimiento atrasado' : 'Seguimiento para hoy') + (l.company && l.name ? ' · ' + l.company : '') }));
    const staleCutoff = dateKey(new Date(Date.now() - 7 * 86400000));
    const staleLeads = data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage) && !l.nextDate && String(l.updatedAt || l.createdAt || '').slice(0, 10) <= staleCutoff).map(l => ({ type: 'lead', id: l.id, rank: String(l.updatedAt || l.createdAt || '').slice(0, 10), title: l.name || l.company || 'Oportunidad sin seguimiento', detail: 'Lead sin próximo paso' + (l.island ? ' · ' + l.island : '') }));
    const quoteFollowUps = data.quotes
      .filter(quote => quote.status === 'Enviada' && quote.followUpDate && quote.followUpDate <= today)
      .map(quote => ({
        type: 'quote',
        id: quote.id,
        rank: quote.followUpDate,
        title: quote.title || 'Presupuesto ' + (quote.number || ''),
        detail: (quote.followUpDate < today ? 'Seguimiento de presupuesto atrasado' : 'Seguimiento de presupuesto para hoy') +
          ' · ' + dateFmt(quote.followUpDate)
      }));
    const urgentIncidents = data.tasks.filter(t => t.category === 'Incidencia' && isTaskOpen(t) && t.priority === 'Alta').map(t => ({ type: 'task', id: t.id, rank: t.due && t.due < today ? t.due : today, title: t.title || 'Incidencia urgente', detail: 'Incidencia de prioridad alta' + (t.due ? ' · vence ' + dateFmt(t.due) : '') }));
    const events = data.events.filter(e => isEventOpen(e) && e.date === today).map(e => ({ type: 'event', id: e.id, rank: e.date + (e.time || ''), title: e.title || 'Cita de hoy', detail: [e.time, e.kind, workName(e.workId) || selected(data.clients, e.clientId), e.island].filter(Boolean).join(' · ') }));
    const invoices = data.invoices.filter(i => outstanding(i) > 0 && i.due && i.due < today).map(i => ({ type: 'invoice', id: i.id, rank: i.due, title: i.title || 'Factura ' + i.number, detail: 'Factura vencida · ' + money(outstanding(i)) + ' pendiente' }));
    const dueWorks = data.works
      .filter(work => !['Terminada', 'Entregada', 'Cancelada'].includes(work.status) && work.end && work.end <= weekAheadKey)
      .map(work => ({
        type: 'work',
        id: work.id,
        rank: work.end,
        title: work.name,
        detail: (work.end < today ? 'Entrega atrasada' : 'Fecha de entrega') + ' · ' + dateFmt(work.end)
      }));
    const items = urgentIncidents.concat(tasks, leads, staleLeads, quoteFollowUps, events, invoices, dueWorks).sort((a, b) => a.rank.localeCompare(b.rank)).slice(0, 6);
    const body = items.length ? '<div class="attention-list">' + items.map((x, i) => '<button class="attention-item" data-action="detail" data-type="' + esc(x.type) + '" data-id="' + esc(x.id) + '"><span class="attention-index">' + String(i + 1).padStart(2, '0') + '</span><span class="attention-copy"><strong>' + esc(x.title) + '</strong><small>' + esc(x.detail) + '</small></span><span class="attention-arrow">↗</span></button>').join('') + '</div>' : '<div class="attention-clear"><span class="attention-check">✓</span><div><strong>Todo al día</strong><p>No hay tareas vencidas, seguimientos atrasados ni entregas próximas.</p></div><button type="button" class="text-link" data-view="myday">Ver mi día →</button></div>';
    return card('Lo que pide atención hoy', body, items.length ? plural(items.length, 'asunto necesita', 'asuntos necesitan') + ' seguimiento' : 'Sin alertas pendientes', '<button class="text-link" data-view="myday">Abrir mi día →</button>');
  }

  function renderRecentActivity() {
    const sources = [
      ['lead', 'leads', 'Lead'], ['client', 'clients', 'Cliente'], ['work', 'works', 'Obra'], ['task', 'tasks', 'Tarea'],
      ['quote', 'quotes', 'Presupuesto'], ['invoice', 'invoices', 'Factura'], ['event', 'events', 'Cita']
    ];
    const records = sources.flatMap(([type, collection, label]) => data[collection].map(item => ({ type, label, item, stamp: item.updatedAt || item.createdAt || item.date || '' })))
      .filter(x => x.stamp).sort((a, b) => String(b.stamp).localeCompare(String(a.stamp))).slice(0, 5);
    const content = records.length ? '<div class="activity-list">' + records.map(x => {
      const title = x.item.title || x.item.name || x.item.company || x.item.number || x.label;
      const state = x.item.stage || x.item.status || x.item.kind || 'Actualizado';
      return '<button class="activity-item" data-action="detail" data-type="' + x.type + '" data-id="' + esc(x.item.id) + '"><span class="activity-mark">' + esc(x.label.slice(0, 1)) + '</span><span class="activity-copy"><strong>' + esc(title) + '</strong><small>' + esc(x.label + ' · ' + state) + '</small></span><time>' + esc(dateFmt(x.stamp, { day: '2-digit', month: 'short' })) + '</time></button>';
    }).join('') + '</div>' : '<div class="activity-empty"><strong>Tu actividad aparecerá aquí</strong><p>Al crear o actualizar leads, clientes, obras y presupuestos podrás seguir los últimos movimientos.</p></div>';
    return card('Actividad reciente', content, 'Últimos registros actualizados', '<button class="text-link" data-view="reports">Ver informes →</button>');
  }


  let callQueueIndex = 0;

  function renderTeam() {
    const people = data.team.slice().sort((a, b) => (a.active === false) - (b.active === false) || String(a.name || '').localeCompare(String(b.name || ''), 'es'));
    const list = people.length ? '<div class="team-grid">' + people.map(p => '<article class="team-card"><div class="team-card-top"><span class="team-avatar">' + esc((p.name || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase()) + '</span><span class="team-state ' + (p.active === false ? 'inactive' : '') + '">' + (p.active === false ? 'Inactivo' : 'Activo') + '</span></div><h3>' + esc(p.name) + '</h3><p>' + esc(p.role || 'Sin puesto indicado') + '</p><div class="team-contact">' + (p.phone ? '<a href="tel:' + esc(p.phone) + '">' + esc(p.phone) + '</a>' : '') + (p.email ? '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '') + '</div><div class="team-card-actions"><button type="button" class="btn btn-sm" data-action="detail" data-type="team" data-id="' + esc(p.id) + '">Ver ficha</button><button type="button" class="btn btn-sm" data-action="edit" data-type="team" data-id="' + esc(p.id) + '">Editar</button></div></article>').join('') + '</div>' : empty('Aún no has añadido a tu equipo', 'Añade las personas que participan en las obras y asígnalas después a tareas y visitas.', 'team', 'Añadir persona');
    return header('OPERACIONES', 'Equipo', 'Responsables y colaboradores de tu empresa.', newBtn('team', 'Añadir persona')) + '<div class="team-summary">' + kpi('Personas activas', people.filter(p => p.active !== false).length, 'disponibles para asignación', '♧') + kpi('Obras con responsable', new Set(data.works.filter(w => w.owner).map(w => w.owner)).size, 'responsables asignados', '▦') + kpi('Tareas asignadas', data.tasks.filter(t => t.owner && isTaskOpen(t)).length, 'trabajos abiertos', '☷') + '</div>' + card('Personas y colaboradores', list, people.length + ' fichas de equipo');
  }
  function kpi(label, value, note, symbol) { return '<div class="kpi"><div class="kpi-label"><span>' + esc(label) + '</span><span class="kpi-symbol">' + symbol + '</span></div><div class="kpi-value">' + esc(value) + '</div><div class="kpi-note">' + esc(note) + '</div></div>'; }
  function defaultProbability(stage) { return ({ Nuevo: 10, Contactado: 25, Cualificado: 50, 'Propuesta enviada': 75 })[stage] || 0; }

  const PAGE_CONFIG = {
    leads: { title: 'Leads', sub: 'Sigue las oportunidades desde el primer contacto hasta el cierre.', type: 'lead', singular: 'lead', collection: 'leads', filter: 'lead', fields: ['stage'] },
    clients: { title: 'Clientes', sub: 'Contactos, empresas y el historial de su relación contigo.', type: 'client', singular: 'cliente', collection: 'clients' },
    works: { title: 'Obras', sub: 'Cada proyecto con su cliente, planificación, presupuesto y avance.', type: 'work', singular: 'obra', collection: 'works', filter: 'work', fields: ['status'] },
    tasks: { title: 'Tareas', sub: 'Responsables, prioridades y fechas límite en un solo sitio.', type: 'task', singular: 'tarea', collection: 'tasks', filter: 'task', fields: ['status', 'priority'] },
    quotes: { title: 'Presupuestos', sub: 'Prepara propuestas, controla su estado y conviértelas en facturas.', type: 'quote', singular: 'presupuesto', collection: 'quotes', filter: 'quote', fields: ['status'] },
    documents: { title: 'Documentos', sub: 'Adjunta facturas, fotos, planos, contratos y otros archivos a tus clientes y obras.', type: 'document', singular: 'documento', collection: 'documents' }
  };
  function islandOptions(selectedIsland) {
    return '<option value="all">Todas las islas</option>' + CANARY_ISLANDS.map(island => '<option value="' + esc(island) + '"' + (selectedIsland === island ? ' selected' : '') + '>' + esc(island) + '</option>').join('');
  }
  function renderKanbanBoard(key, items) {
    const isLead = key === 'leads';
    const isTask = key === 'tasks';
    const type = isLead ? 'lead' : isTask ? 'task' : 'work';
    const stages = STATUS[isLead ? 'lead' : isTask ? 'task' : 'work'];
    const field = isLead ? 'stage' : 'status';
    const columns = stages.map(stage => {
      const cards = items.filter(item => (item[field] || stages[0]) === stage);
      const cardRows = cards.map(item => {
        const title = isLead ? (item.name || item.company || 'Lead sin nombre') : isTask ? (item.title || 'Tarea sin título') : (item.name || 'Obra sin nombre');
        const linkedClient = !isLead ? data.clients.find(client => client.id === item.clientId) : null;
        const taskWork = isTask ? data.works.find(work => work.id === item.workId) : null;
        const itemIsland = item.island || (linkedClient && linkedClient.island) || (taskWork && taskWork.island) || '';
        const info = isLead
          ? [item.company && item.name ? item.company : '', item.island, item.nextDate ? 'Seguimiento ' + dateFmt(item.nextDate) : 'Sin próximo paso'].filter(Boolean).join(' · ')
          : isTask ? [item.category || 'General', item.priority ? 'Prioridad ' + item.priority : '', item.due ? ((item.due < today && isTaskOpen(item)) ? 'Vencida ' : 'Vence ') + dateFmt(item.due) : 'Sin fecha', workName(item.workId) || selected(data.clients, item.clientId)].filter(Boolean).join(' · ')
          : [selected(data.clients, item.clientId), itemIsland, item.end ? 'Entrega ' + dateFmt(item.end) : 'Sin fecha de entrega'].filter(Boolean).join(' · ');
        const amount = isLead ? money(item.value) : isTask ? '' : money(item.budget);
        const select = '<label class="kanban-move-label" for="move-' + type + '-' + esc(item.id) + '">Mover a</label><select class="kanban-move" id="move-' + type + '-' + esc(item.id) + '" data-move-type="' + type + '" data-id="' + esc(item.id) + '" aria-label="Mover ' + esc(title) + ' a otra fase">' + stages.map(option => '<option value="' + esc(option) + '"' + (option === stage ? ' selected' : '') + '>' + esc(option) + '</option>').join('') + '</select>';
        return '<article class="kanban-card" draggable="true" data-drag-type="' + type + '" data-drag-id="' + esc(item.id) + '"><button type="button" class="kanban-card-open" data-action="detail" data-type="' + type + '" data-id="' + esc(item.id) + '"><span class="kanban-drag-handle" aria-hidden="true">⠿</span><strong>' + esc(title) + '</strong><span>' + esc(info || 'Sin información adicional') + '</span>' + (!isTask ? '<span class="kanban-card-bottom"><b>' + esc(amount) + '</b>' + (isLead && item.owner ? '<small>' + esc(teamName(item.owner)) + '</small>' : !isLead ? '<small>' + Math.round(num(item.progress)) + '% completado</small>' : '') + '</span>' : item.owner ? '<span class="kanban-card-bottom"><small>' + esc(teamName(item.owner)) + '</small></span>' : '') + (!isLead && !isTask ? '<span class="progress"><i style="width:' + Math.min(100, Math.max(0, num(item.progress))) + '%"></i></span>' : '') + '</button>' + select + (isTask ? taskStatusButton(item.id, item.status) : '') + '</article>';
      }).join('');
      return '<section class="kanban-column" data-drop-type="' + type + '" data-drop-status="' + esc(stage) + '"><header><strong>' + esc(stage) + '</strong><span>' + cards.length + '</span></header><div class="kanban-column-cards">' + (cardRows || '<p class="kanban-empty">Suelta aquí para mover a esta fase</p>') + '</div></section>';
    }).join('');
    return '<div class="kanban-board" aria-label="Tablero por fases de ' + (isLead ? 'leads' : isTask ? 'tareas' : 'obras') + '">' + columns + '</div>';
  }
  function renderListView(key) {
    const cfg = PAGE_CONFIG[key];
    if (!cfg) return renderDashboard();
    const headerActions = newBtn(cfg.type, 'Nuevo ' + cfg.singular);
    const head = header(key === 'leads' || key === 'quotes' ? 'COMERCIAL' : key === 'works' ? 'OPERACIONES' : key === 'tasks' ? 'ORGANIZACIÓN' : key === 'documents' ? 'ADMINISTRACIÓN' : 'RELACIONES', cfg.title, cfg.sub, headerActions);
    let items = data[cfg.collection].slice();
    const q = normalizeSearchText(searchText);
    if (q) items = items.filter(x => normalizeSearchText(JSON.stringify(x) + ' ' + clientName(x.clientId) + ' ' + workName(x.workId) + ' ' + teamName(x.owner)).includes(q));
    if (filterValue !== 'all') items = items.filter(x => [x.stage, x.status, x.priority, x.kind].includes(filterValue));
    if (islandFilter !== 'all' && ['leads', 'clients', 'works'].includes(key)) items = items.filter(x => (x.island || (key === 'works' ? (data.clients.find(client => client.id === x.clientId) || {}).island : '')) === islandFilter);
    if (key === 'tasks') items.sort((a, b) => Number(!isTaskOpen(a)) - Number(!isTaskOpen(b)) || (a.due || '9999').localeCompare(b.due || '9999'));
    else items.sort((a, b) => (key === 'clients' ? Number(b.pinned === 'Importante') - Number(a.pinned === 'Importante') : 0) || String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
    const toolbar = '<div class="toolbar"><div class="search"><input id="search-input" type="search" value="' + esc(searchText) + '" placeholder="Buscar ' + esc(cfg.title.toLowerCase()) + '..." aria-label="Buscar ' + esc(cfg.title.toLowerCase()) + '"></div>' + (cfg.fields ? '<select id="filter-select" aria-label="Filtrar por estado"><option value="all">Todos los estados</option>' + STATUS[cfg.filter].map(s => '<option value="' + esc(s) + '"' + (filterValue === s ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + (key === 'tasks' ? '<option value="Alta"' + (filterValue === 'Alta' ? ' selected' : '') + '>Alta</option><option value="Media"' + (filterValue === 'Media' ? ' selected' : '') + '>Media</option><option value="Baja"' + (filterValue === 'Baja' ? ' selected' : '') + '>Baja</option>' : '') + '</select>' : '') + (['leads', 'clients', 'works'].includes(key) ? '<select id="island-filter" aria-label="Filtrar por isla">' + islandOptions(islandFilter) + '</select>' : '') + '<span class="muted small">' + items.length + (items.length === 1 ? ' registro' : ' registros') + '</span></div>';
    const hasBoard = ['leads', 'works', 'tasks'].includes(key);
    const boardDescription = key === 'leads' ? 'Arrastra cada oportunidad a otra fase; en móvil, usa el asa ⠿. También puedes elegir «Mover a». Abre la ficha para contactar o convertirla en cliente.' : key === 'tasks' ? 'Arrastra las tareas para cambiar su estado; en móvil, usa el asa ⠿. También puedes elegir «Mover a».' : 'Arrastra las obras a la fase siguiente; en móvil, usa el asa ⠿. También puedes elegir «Mover a» para actualizar su estado.';
    const modeToggle = hasBoard ? '<div class="board-toolbar">' + (viewModes[key] === 'board' ? '<p>' + esc(boardDescription) + '</p>' : '') + '<div class="view-switch" aria-label="Vista de registros"><button type="button" class="' + (viewModes[key] === 'board' ? 'active' : '') + '" data-action="toggle-view-mode" data-view-mode="board" data-list-key="' + key + '">Kanban</button><button type="button" class="' + (viewModes[key] === 'list' ? 'active' : '') + '" data-action="toggle-view-mode" data-view-mode="list" data-list-key="' + key + '">Lista</button></div></div>' : '';
    const content = !items.length ? empty(q || filterValue !== 'all' || islandFilter !== 'all' ? 'No se encontraron resultados' : 'Todavía no hay registros', q ? 'Prueba con otra búsqueda.' : 'Crea el primero para empezar a organizarlo.', cfg.type, 'Crear ' + cfg.singular) : hasBoard && viewModes[key] === 'board' ? renderKanbanBoard(key, items) : '<div class="list">' + items.map(x => renderListRow(key, x)).join('') + '</div>';
    return head + '<section class="card">' + modeToggle + toolbar + content + '</section>';
  }

  function renderListRow(key, x) {
    if (key === 'leads') {
      const nextAction = x.clientId
        ? '<button type="button" class="btn btn-sm" data-action="detail" data-type="client" data-id="' + esc(x.clientId) + '">Abrir cliente →</button>'
        : x.stage !== 'Perdido' ? '<button type="button" class="btn btn-sm btn-primary" data-action="convert-lead" data-id="' + esc(x.id) + '">Pasar a cliente →</button>' : '<button type="button" class="btn btn-sm" data-action="detail" data-type="lead" data-id="' + esc(x.id) + '">Ver oportunidad →</button>';
      return '<div class="row-item list-flow-row"><div class="row-main" data-action="detail" data-type="lead" data-id="' + esc(x.id) + '"><div class="row-title">' + esc(x.name || x.company) + badge(x.stage) + '</div><div class="row-sub">' + esc((x.company && x.name ? x.company + ' · ' : '') + (x.island ? x.island + ' · ' : '') + (x.source || 'Origen sin indicar') + (x.nextDate ? ' · próximo paso ' + dateFmt(x.nextDate) : ' · sin seguimiento')) + '</div></div><div class="row-end"><div class="row-value-block"><div class="row-amount">' + esc(money(x.value)) + '</div><div class="row-date">' + esc(x.owner ? teamName(x.owner) : 'Valor estimado') + '</div></div>' + nextAction + '</div></div>';
    }
    if (key === 'clients') return '<div class="row-item list-flow-row"><div class="row-main" data-action="detail" data-type="client" data-id="' + esc(x.id) + '"><div class="row-title">' + (x.pinned === 'Importante' ? '<span aria-label="Cliente importante">★ </span>' : '') + esc(x.company || x.name) + '</div><div class="row-sub">' + esc([x.name && x.company ? x.name : '', x.island, x.email, x.phone, plural(data.works.filter(w => w.clientId === x.id).length, 'obra', 'obras')].filter(Boolean).join(' · ')) + '</div></div><div class="row-end"><span class="row-date">' + esc(x.city || '') + '</span><div class="client-row-actions">' + (whatsappUrl(x.phone, '') ? '<a class="btn btn-sm" href="tel:+' + phoneDigits(x.phone) + '">Llamar</a><button type="button" class="btn btn-sm" data-action="inbox-chat" data-type="client" data-id="' + esc(x.id) + '">Escribir</button>' : '') + '<button type="button" class="btn btn-sm" data-action="quick-new" data-type="work" data-client-id="' + esc(x.id) + '">＋ Crear obra</button></div></div></div>';
    if (key === 'works') return '<div class="row-item list-flow-row"><div class="row-main" data-action="detail" data-type="work" data-id="' + esc(x.id) + '"><div class="row-title">' + esc(x.name) + badge(x.status) + '</div><div class="row-sub">' + esc(selected(data.clients, x.clientId) + (x.island ? ' · ' + x.island : '') + (x.address ? ' · ' + x.address : '') + (x.end ? ' · entrega ' + dateFmt(x.end) : '')) + '</div><div class="progress" style="margin-top:8px"><i style="width:' + Math.min(100, Math.max(0, num(x.progress))) + '%"></i></div></div><div class="row-end"><div class="row-value-block"><div class="row-amount">' + esc(money(x.budget)) + '</div><div class="row-date">' + esc(Math.round(num(x.progress)) + '% completado') + '</div></div><div class="row-quick-actions"><button type="button" class="btn btn-sm" data-action="quick-new" data-type="task" data-client-id="' + esc(x.clientId || '') + '" data-work-id="' + esc(x.id) + '">＋ Tarea</button><button type="button" class="btn btn-sm" data-action="quick-new" data-type="quote" data-client-id="' + esc(x.clientId || '') + '" data-work-id="' + esc(x.id) + '">Presupuesto</button>' + workQuickActions(x) + '</div></div></div>';
    if (key === 'tasks') {
      return '<div class="row-item"><div class="row-main" data-action="detail" data-type="task" data-id="' + esc(x.id) + '"><div class="row-title">' + esc(x.title) + badge(x.status) + badge(x.category || 'General') + badge(x.priority || 'Media') + '</div><div class="row-sub">' + esc(workName(x.workId) || selected(data.clients, x.clientId) || 'Sin proyecto') + (x.owner ? ' · ' + teamName(x.owner) : '') + '</div></div><div class="row-end"><span class="row-date">' + esc(x.due ? 'Vence ' + dateFmt(x.due) : 'Sin fecha') + '</span>' + taskStatusButton(x.id, x.status) + '</div></div>';
    }
    if (key === 'quotes') return row(x.title || ('Presupuesto ' + x.number), selected(data.clients, x.clientId) + (x.workId ? ' · ' + workName(x.workId) : '') + (x.validUntil ? ' · válido hasta ' + dateFmt(x.validUntil) : ''), x.status, amountEnd(total(x), dateFmt(x.date)), '', x.id, 'quote');
    return '<div class="row-item" data-action="detail" data-type="document" data-id="' + esc(x.id) + '"><div class="row-main"><div class="row-title">' + esc(x.title) + badge(x.kind || 'Documento') + '</div><div class="row-sub">' + esc(workName(x.workId) || selected(data.clients, x.clientId) || 'Sin asociar') + (x.notes ? ' · ' + esc(x.notes) : '') + '</div></div><div class="row-end">' + documentAction(x) + '<div class="row-actions"><button class="tiny-btn" data-action="edit" data-type="document" data-id="' + esc(x.id) + '">Editar</button><button class="tiny-btn danger" data-action="delete" data-type="document" data-id="' + esc(x.id) + '">Eliminar</button></div></div></div>';
  }

  function renderSettings() {
    const tabs = [['empresa', 'Empresa'], ['marca', 'Marca'], ['costes', 'Costes Coelca'], ['equipo', 'Equipo'], ['datos', 'Datos y nube']];
    const nav = '<div class="settings-tabs">' + tabs.map(x => '<button class="' + (settingsTab === x[0] ? 'active' : '') + '" data-action="settings-tab" data-tab="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
    if (settingsTab === 'marca') return renderBrandSettings(nav);
    if (settingsTab === 'costes') return renderCoelcaCostSettings(nav);
    if (settingsTab === 'empresa') {
      return header('PERSONALIZACIÓN', 'Ajustes', 'Configura los datos de tu negocio y cómo quieres trabajar.') + nav +
        '<section class="card"><div class="card-head"><div><h2>Datos de empresa</h2><p>Se usarán en la aplicación y los informes.</p></div></div><form id="company-form"><div class="fields">' +
        settingsField('name', 'Nombre comercial', data.company.name, 'text', 'full', 'Mi empresa') +
        settingsField('taxId', 'CIF / NIF', data.company.taxId, 'text') +
        settingsField('phone', 'Teléfono', data.company.phone, 'tel') +
        settingsField('email', 'Correo electrónico', data.company.email, 'email') +
        settingsField('owner', 'Tu nombre', data.company.owner, 'text') +
        settingsField('taxRate', 'IGIC por defecto (%)', data.company.taxRate, 'number') +
        settingsField('laborOfficialCost', 'Coste real oficial 1.ª (€/h)', data.company.laborOfficialCost, 'number') +
        settingsField('laborHelperCost', 'Coste real ayudante (€/h)', data.company.laborHelperCost, 'number') +
        '<p class="modal-note full" style="grid-column:1/-1;margin:0">Tipo general en Canarias: 7 %. Ajusta el porcentaje si la operación lleva otro tipo o está exenta.</p>' +
        '<p class="modal-note full" style="grid-column:1/-1;margin:0">El coste horario es solo interno. Si lo dejas vacío, se usa una referencia CYPE orientativa (25,52 €/h para oficial y 23,54 €/h para ayudante), no el coste real de tu empresa.</p>' +
        settingsField('address', 'Dirección', data.company.address, 'text', 'full') +
        '</div><div style="margin-top:14px">' + btn('Guardar empresa', 'save-company', 'btn-primary', ' type="submit"') + '</div></form></section>' +
        '<div style="margin-top:14px">' + card('Cómo se organiza la información', '<div class="list"><div class="row-item"><div class="row-main"><div class="row-title">Lead → cliente</div><div class="row-sub">Convierte un contacto ganado y conserva su historial comercial.</div></div></div><div class="row-item"><div class="row-main"><div class="row-title">Cliente → obras</div><div class="row-sub">Un cliente puede tener varias obras, presupuestos, facturas y tareas.</div></div></div><div class="row-item"><div class="row-main"><div class="row-title">Obra → tareas y costes</div><div class="row-sub">Asigna responsables, fechas, gastos y documentación vinculada.</div></div></div></div>', 'Los datos se guardan primero en este dispositivo.') + '</div>';
    }
    if (settingsTab === 'equipo') {
      const list = data.team.length ? '<div class="list">' + data.team.map(x => row(x.name, [x.role, x.email, x.phone].filter(Boolean).join(' · '), x.active === false ? 'Inactivo' : 'Activo', '<div class="row-actions"><button class="tiny-btn" data-action="edit" data-type="team" data-id="' + esc(x.id) + '">Editar</button><button class="tiny-btn danger" data-action="delete" data-type="team" data-id="' + esc(x.id) + '">Eliminar</button></div>', '', x.id, 'team')).join('') + '</div>' : empty('Añade a tu equipo', 'Después podrás asignar responsables a las obras y tareas.', 'team', 'Añadir persona');
      return header('PERSONAS', 'Ajustes', 'Organiza responsables y asignaciones.') + nav + card('Equipo', list, 'Personas que pueden aparecer como responsables', newBtn('team', 'Añadir persona'));
    }
    const cloudWarning = cloudProblem ? '<div class="cloud-alert" role="alert"><p>' + esc(cloudProblem) + '</p></div>' : '';
    const cloudPanel = '<div class="card"><div class="card-head"><div><h2>Sincronización privada</h2><p>La cuenta sirve en ambas apps; cada una conserva sus datos en una tabla independiente.</p></div><span class="badge ' + (cloudProblem ? 'yellow' : cloudUser ? 'green' : '') + '">' + esc(cloudUser ? cloudUser.email : cloudProblem ? 'Requiere atención' : 'Desconectado') + '</span></div>' + cloudWarning +
      (cloudUser ? '<p class="modal-note">Los cambios se sincronizan en segundo plano cuando hay conexión. Las copias locales siguen disponibles sin internet.</p><div class="head-actions"><button class="btn btn-primary" data-action="cloud-sync">Sincronizar ahora</button><button class="btn" data-action="cloud-logout">Cerrar sesión</button></div>' :
        '<p class="modal-note">El almacenamiento y las copias JSON funcionan sin cuenta. Para sincronizar entre móvil y ordenador, inicia sesión con la misma cuenta en las dos aplicaciones.</p><form id="cloud-form"><div class="fields"><div class="field"><label for="cloud-email">Correo</label><input id="cloud-email" name="email" type="email" value="' + esc(cloudEmailDraft) + '" autocomplete="username" required></div><div class="field"><label for="cloud-password">Contraseña</label><input id="cloud-password" name="password" type="password" autocomplete="current-password" maxlength="256"><span class="hint">Usa al menos 14 caracteres al crear o restablecer tu contraseña.</span></div><div class="field"><label for="cloud-code">Código de verificación</label><input id="cloud-code" name="code" type="password" maxlength="64" autocomplete="one-time-code"></div></div><div class="head-actions" style="margin-top:12px"><button class="btn btn-primary" type="submit" data-cloud-mode="login">Iniciar sesión</button><button class="btn" type="submit" data-cloud-mode="send-code">Enviar código</button><button class="btn" type="submit" data-cloud-mode="verify">Verificar correo y guardar contraseña</button></div></form>') +
       '</div>';
    const recoveryAlert = storageRecoveryRequired ? '<div class="cloud-alert" role="alert"><strong>No guardes cambios todavía</strong><p>Los datos locales no se pudieron leer. Se conservaron sin sobrescribirlos. Restaura una copia JSON válida para recuperar el uso normal de la app.</p></div>' : '';
    const cloudReplaceAlert = replaceCloudOnNextSync ? '<div class="cloud-alert" role="status"><strong>Restauración pendiente de sincronizar</strong><p>La próxima sincronización sustituirá la copia de nube con el respaldo que acabas de restaurar.</p></div>' : '';
    const dataPanel = '<div class="card"><div class="card-head"><div><h2>Copias y exportaciones</h2><p>Conserva tus datos o llévalos a otra instalación.</p></div></div>' + recoveryAlert + cloudReplaceAlert + '<div class="head-actions"><button class="btn btn-primary" data-action="backup"' + (storageRecoveryRequired ? ' disabled' : '') + '>Descargar copia JSON</button><button class="btn" data-action="restore">Restaurar copia</button><button class="btn" data-action="export-all"' + (storageRecoveryRequired ? ' disabled' : '') + '>Exportar registros CSV</button><input id="restore-input" type="file" accept="application/json,.json" hidden></div><p class="modal-note" style="margin-top:12px">La copia JSON incluye todos los registros, relaciones, configuración e historial de cobros. Antes de restaurar se descarga una copia del estado actual.</p></div>';
    return header('DATOS', 'Ajustes', 'Copias de seguridad y sincronización en tus dispositivos.') + nav + '<div class="stack">' + renderSyncConflictsPanel() + dataPanel + cloudPanel + card('Almacenamiento', '<div class="row-item"><div class="row-main"><div class="row-title">Datos locales</div><div class="row-sub">' + (storageRecoveryRequired ? 'Recuperación necesaria antes de seguir editando.' : 'Guardados automáticamente en este dispositivo.') + '</div></div><span class="badge ' + (storageRecoveryRequired ? 'yellow' : 'green') + '">' + (storageRecoveryRequired ? 'Revisar' : 'Activo') + '</span></div>', 'Sin conexión disponible') + '</div>';
  }
  function settingsField(name, label, value, type, size, placeholder) {
    return '<div class="field ' + (size || '') + '"><label for="co-' + name + '">' + esc(label) + '</label><input id="co-' + name + '" name="' + name + '" type="' + (type || 'text') + '"' + (type === 'number' ? ' step="0.01" min="0"' : '') + ' value="' + esc(value == null ? '' : value) + '"' + (placeholder ? ' placeholder="' + esc(placeholder) + '"' : '') + '></div>';
  }

  function renderDetail(type, id) {
    const map = { lead: 'leads', client: 'clients', work: 'works', task: 'tasks', quote: 'quotes', invoice: 'invoices', expense: 'expenses', event: 'events', document: 'documents', team: 'team', payment: 'payments' };
    const collection = map[type];
    const item = collection && data[collection].find(x => x.id === id);
    if (!item) return;
    const title = item.name || item.company || item.title || item.number || item.kind || 'Detalle';
    const facts = [];
    const add = (label, value, internal) => { if (value !== '' && value != null) facts.push('<div class="row-item' + (internal ? ' internal-only' : '') + '"><div class="row-main"><div class="row-sub">' + esc(label) + '</div><div class="row-title">' + esc(value) + '</div></div></div>'); };
    if (['lead', 'client'].includes(type)) {
      add('Idioma', CONTACT_LANGUAGES[item.contactLanguage] || '');
      add('Canal preferido', item.contactChannel);
      add('Horario preferido', [item.contactHours, item.contactFrom && item.contactUntil ? item.contactFrom + '–' + item.contactUntil : ''].filter(Boolean).join(' · '));
      add('Consentimiento registrado', item.contactConsent);
      add('Qué le preocupa', item.concern);
    }
    if (type === 'lead') { add('Temperatura', item.temperature); add('Empresa', item.company); add('Estado', item.stage); add('Teléfono', item.phone); add('Correo', item.email); add('Isla', item.island); add('Dirección de visita', item.address); add('Coordenadas', siteCoordinates(item) ? siteCoordinates(item).join(', ') : ''); add('Origen', item.source); add('Valor estimado', money(item.value)); add('Próximo seguimiento', dateFmt(item.nextDate)); add('Notas', item.notes); }
    if (type === 'client') { add('Contacto', item.name); add('CIF / NIF', item.taxId); add('Teléfono', item.phone); add('Correo', item.email); add('Isla', item.island); add('Dirección', item.address); add('Notas', item.notes); }
    if (type === 'work') { add('Cliente', selected(data.clients, item.clientId)); add('Estado', item.status); add('Isla', item.island); add('Dirección', item.address); add('Coordenadas', siteCoordinates(item) ? siteCoordinates(item).join(', ') : ''); add('Inicio', dateFmt(item.start)); add('Entrega prevista', dateFmt(item.end)); add('Presupuesto', money(item.budget)); add('Avance', num(item.progress) + '%'); add('Responsable', teamName(item.owner)); add('Notas', item.notes); }
    if (type === 'task') { add('Tipo de seguimiento', item.category || 'General'); add('Estado', item.status); add('Prioridad', item.priority); add('Obra', workName(item.workId)); add('Cliente', selected(data.clients, item.clientId)); add('Fecha límite', dateFmt(item.due)); add('Responsable', teamName(item.owner)); add('Descripción', item.description); }
    if (type === 'quote') { add('Cliente', selected(data.clients, item.clientId)); add('Obra', workName(item.workId)); add('Estado', item.status); add('Fecha', dateFmt(item.date)); add('Válido hasta', dateFmt(item.validUntil)); if (item.status === 'Enviada' && item.followUpDate) add('Próxima gestión', dateFmt(item.followUpDate)); if (!Array.isArray(item.items) || !item.items.length) { add('Base imponible', money(item.amount)); add(item.taxName || (num(item.taxRate) === 21 ? 'Impuesto anterior' : 'IGIC'), num(item.taxRate) + '%'); add('Total', money(total(item))); } add('Condiciones para el cliente', item.clientTerms); add('Notas internas', item.notes, true); }
    if (type === 'invoice') { add('Cliente', selected(data.clients, item.clientId)); add('Obra', workName(item.workId)); add('Estado', item.status); add('Emisión', dateFmt(item.date)); add('Vencimiento', dateFmt(item.due)); if (!Array.isArray(item.items) || !item.items.length) { add('Base imponible', money(item.amount)); add(item.taxName || (num(item.taxRate) === 21 ? 'Impuesto anterior' : 'IGIC'), num(item.taxRate) + '%'); add('Total', money(total(item))); } add('Cobrado', money(paidFor(item))); add('Pendiente', money(outstanding(item))); add('Descripción', item.notes); }
    if (type === 'expense') { add('Categoría', item.category); add('Proveedor', item.vendor); add('Fecha', dateFmt(item.date)); add('Importe', money(item.amount)); add('Obra', workName(item.workId)); add('Notas', item.notes); }
    if (type === 'event') { add('Fecha', dateFmt(item.date)); add('Hora', item.time); add('Tipo', item.kind); add('Isla', item.island); add('Dirección', item.address); add('Coordenadas', siteCoordinates(item) ? siteCoordinates(item).join(', ') : ''); add('Responsable', teamName(item.owner)); add('Notas', item.notes); }
    if (type === 'document') {
      add('Tipo', item.kind);
      add('Relacionado con', workName(item.workId) || selected(data.clients, item.clientId));
      add('Factura', selected(data.invoices, item.invoiceId));
      add('Archivo', item.attachment?.name);
      add('Notas', item.notes);
    }
    if (type === 'team') { add('Puesto', item.role); add('Correo', item.email); add('Teléfono', item.phone); add('Estado', item.active === false ? 'Inactivo' : 'Activo'); }
    if (type === 'payment') { add('Factura', selected(data.invoices, item.invoiceId)); add('Fecha', dateFmt(item.date)); add('Método', item.method); add('Importe', money(item.amount)); add('Notas', item.notes); }
    const linkedInvoice = type === 'quote' ? data.invoices.find(invoice => invoice.sourceQuoteId === item.id) : null;
    const quoteInvoiceAction = type !== 'quote' ? '' : linkedInvoice
      ? '<button type="button" class="btn btn-primary btn-sm" data-action="detail" data-type="invoice" data-id="' + esc(linkedInvoice.id) + '">Abrir factura</button>'
      : item.status !== 'Rechazada' ? '<button type="button" class="btn btn-primary btn-sm" data-action="quote-to-invoice" data-id="' + esc(id) + '">Crear factura</button>' : '';
    const documentActionButton = '<button type="button" class="btn btn-sm" data-action="preview-customer-document" data-type="' + esc(type) + '" data-id="' + esc(id) + '">Vista de cliente / compartir PDF</button>';
    const extraActions = type === 'task' ? taskStatusButton(id, item.status) : type === 'lead' && !item.clientId && item.stage !== 'Perdido' ? '<button type="button" class="btn btn-primary btn-sm" data-action="convert-lead" data-id="' + esc(id) + '">Pasar a cliente</button>' : type === 'quote' ? documentActionButton + quoteInvoiceAction : type === 'document' ? documentAction(item) : type === 'invoice' ? '<button type="button" class="btn btn-sm" data-action="invoice-attachment" data-id="' + esc(id) + '">Adjuntar justificante</button>' + documentActionButton + (outstanding(item) > 0 ? '<button class="btn btn-primary btn-sm" data-action="payment" data-id="' + esc(id) + '">Registrar cobro</button>' : '') : '';
    const breakdown = type === 'quote' ? quoteBreakdown(item) : type === 'invoice' && Array.isArray(item.items) && item.items.length ? quoteBreakdown(item) : '';
    const materialsMarkup = type === 'quote' ? quoteMaterialsMarkup(item) : '';
    const quoteInternal = type === 'quote' ? quoteRevisionMarkup(item) + quoteActualCostMarkup(item) : '';
    const internalProfit = ['quote', 'invoice'].includes(type) ? quoteProfitSummaryMarkup() : '';
    const processPanel = type === 'lead' ? leadProcessPanel(item) : ['client', 'work'].includes(type) ? clientWorkProcessPanel(type, item, id) : '';
    const solarPanel = type === 'work' ? renderSolarStudyPanel(item, id) : '';
    const locationPanel = renderLocationPanel(type, item);
    const activityPanel = activityTimeline(type, item);
    const lastContact = ['lead', 'client'].includes(type) && item.phone ? cqLastContact(type, item) : null;
    const idle = cqDays(lastContact?.date);
    const contactBar = ['lead', 'client'].includes(type) && item.phone
      ? '<div class="ctc-bar ' + (idle > 14 ? 'hot' : idle === null || idle > 9 ? 'warm' : 'cool') +
        '" data-contact-group><div class="ctc-info"><strong>' +
        (idle === null ? 'Sin contactos registrados' : idle === 0 ? 'Contactado hoy' : 'Último contacto hace ' + idle + ' d') +
        '</strong><small>' + esc(item.phone) + '</small></div>' + contactActions(type, item, idle, false) + '</div>' : '';
    const pinnedNote = ['lead', 'client'].includes(type) && item.pinnedNote
      ? '<section class="context-panel"><h3>Nota fijada</h3><p>' + esc(item.pinnedNote) + '</p></section>' : '';
    const temperatures = type === 'lead' ? '<section class="context-panel"><h3>Temperatura del lead</h3><div class="view-switch">' + LEAD_TEMPERATURES.map(temperature =>
      '<button type="button" data-action="lead-temperature" data-id="' + esc(id) + '" data-temperature="' + esc(temperature) +
      '" aria-pressed="' + (item.temperature === temperature) + '"' + (item.temperature === temperature ? ' class="active"' : '') + '>' + temperature + '</button>').join('') + '</div></section>' : '';
    const relationships = type === 'invoice'
      ? relationshipGroup('Documentos adjuntos', 'document', data.documents.filter(document => document.invoiceId === id))
      : renderRelationships(type, item, id);
    const imagePreview = type === 'document' && /^image\/(jpeg|png|webp)$/.test(item.attachment?.type)
      ? '<img class="document-preview" alt="' + esc(item.attachment.name) + '" src="' + esc(attachmentImageUrl(item.attachment)) + '">' : '';
    const undoButton = undoSharedEdit.some(({ key, before }) => key === TYPE_COLLECTION[type] && before.id === id)
      ? '<button type="button" class="btn btn-sm" data-action="undo-shared-edit">Deshacer cambio compartido</button>' : '';
    const documentHeader = ['quote', 'invoice'].includes(type) ? documentBrandMarkup(type, item) : '';
    const modal = '<div class="modal-backdrop" data-action="backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="detail-title"><div class="modal-head"><h2 id="detail-title">' + esc(title) + '</h2><button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><div class="modal-body">' + documentHeader + contactBar + pinnedNote + temperatures + processPanel + deliveryPanel(type, item) + solarPanel + activityPanel + locationPanel + '<div class="list">' + facts.join('') + '</div>' + breakdown + materialsMarkup + internalProfit + quoteInternal + imagePreview + relationships + '</div><div class="modal-foot"><div>' + workflowButton(type, item) + extraActions + undoButton + assistantButton(type, id) + '</div><div><button type="button" class="btn btn-danger btn-sm" data-action="delete" data-type="' + type + '" data-id="' + esc(id) + '">Eliminar</button><button type="button" class="btn btn-primary btn-sm" data-action="edit" data-type="' + type + '" data-id="' + esc(id) + '">Editar</button></div></div></section></div>';
    $('#modal-root').innerHTML = modal;
    if (imagePreview && !item.attachment.content) {
      const preview = $('.document-preview', $('#modal-root'));
      attachmentContent(item.attachment).then(content => {
        if (preview.isConnected) preview.src = attachmentImageUrl({ ...item.attachment, content });
      }).catch(() => {});
    }
    if (internalProfit) updateQuoteProfitSummary($('.quote-profit-summary', $('#modal-root')), quoteProfitStats(item.items, item.amount));
  }

  const CONTACT_LANGUAGES = { es: 'Español', en: 'English', de: 'Deutsch' };
  const LEAD_TEMPERATURES = ['Frío', 'Tibio', 'Caliente'];
  const CONTACT_FIELDS = [
    ['contactLanguage', 'Idioma de contacto', 'language'],
    ['contactChannel', 'Canal preferido', 'select', false, ['', 'Llamada', 'WhatsApp', 'Correo']],
    ['contactHours', 'Horario preferido', 'text'],
    ['contactFrom', 'Hora de contacto desde', 'time'],
    ['contactUntil', 'Hora de contacto hasta', 'time'],
    ['contactConsent', 'Consentimiento registrado', 'select', false, ['', 'WhatsApp', 'Correo', 'WhatsApp y correo', 'Denegado']],
    ['pinnedNote', 'Nota fijada', 'textarea', false, null, 'full'],
    ['concern', 'Qué le preocupa', 'text']
  ];

  const FIELDS = {
    lead: [
      ['name', 'Nombre de contacto', 'text', true], ['company', 'Empresa', 'text'], ['taxId', 'CIF / NIF', 'text'], ['phone', 'Teléfono', 'tel'], ['email', 'Correo', 'email'], ['island', 'Isla', 'select', false, CANARY_ISLANDS], ['address', 'Dirección de visita', 'text', false, null, 'full'], ['latitude', 'Latitud (opcional)', 'number'], ['longitude', 'Longitud (opcional)', 'number'], ['source', 'Origen', 'select', false, ['Recomendación', 'Web', 'Llamada', 'Redes sociales', 'Visita', 'Otro']], ['stage', 'Estado del lead', 'select', false, STATUS.lead], ['value', 'Valor estimado (€)', 'number'], ['probability', 'Probabilidad (%)', 'number'], ['nextDate', 'Próximo seguimiento', 'date'], ['owner', 'Responsable', 'team'], ['notes', 'Notas', 'textarea', false, null, 'full'],
      ...CONTACT_FIELDS, ['temperature', 'Temperatura', 'select', false, ['', ...LEAD_TEMPERATURES]]
    ],
    client: [
      ['company', 'Empresa / nombre comercial', 'text', true], ['name', 'Persona de contacto', 'text'], ['taxId', 'CIF / NIF', 'text'], ['phone', 'Teléfono', 'tel'], ['email', 'Correo', 'email'], ['island', 'Isla', 'select', false, CANARY_ISLANDS], ['address', 'Dirección', 'text', false, null, 'full'], ['latitude', 'Latitud (opcional)', 'number'], ['longitude', 'Longitud (opcional)', 'number'], ['notes', 'Notas', 'textarea', false, null, 'full'],
      ...CONTACT_FIELDS, ['pinned', 'Prioridad del cliente', 'select', false, ['', 'Importante']]
    ],
    work: [
      ['name', 'Nombre de la obra', 'text', true], ['clientId', 'Cliente', 'client', true], ['status', 'Estado', 'select', false, STATUS.work], ['island', 'Isla', 'select', false, CANARY_ISLANDS], ['address', 'Dirección de la obra', 'text', false, null, 'full'], ['latitude', 'Latitud (opcional)', 'number'], ['longitude', 'Longitud (opcional)', 'number'], ['start', 'Fecha de inicio', 'date'], ['end', 'Fecha prevista de entrega', 'date'], ['budget', 'Presupuesto (€)', 'number'], ['progress', 'Avance (%)', 'number'], ['owner', 'Responsable', 'team'], ['notes', 'Descripción / notas', 'textarea', false, null, 'full']
    ],
    task: [
      ['title', 'Tarea', 'text', true], ['category', 'Tipo de seguimiento', 'select', false, TASK_CATEGORIES], ['workId', 'Obra relacionada', 'work'], ['clientId', 'Cliente', 'client'], ['due', 'Fecha límite', 'date'], ['priority', 'Prioridad', 'select', false, ['Alta', 'Media', 'Baja']], ['status', 'Estado', 'select', false, STATUS.task], ['owner', 'Responsable', 'team'], ['description', 'Descripción', 'textarea', false, null, 'full']
    ],
    quote: [
      ['title', 'Concepto / asunto', 'text', true], ['number', 'Número de presupuesto', 'text'], ['clientId', 'Cliente', 'client', true], ['workId', 'Obra relacionada', 'work'], ['date', 'Fecha', 'date'], ['validUntil', 'Válido hasta', 'date'], ['sendBy', 'Recordarme enviar el presupuesto el', 'date'], ['followUpDate', 'Próxima gestión si está enviado', 'date'], ['taxRate', 'IGIC (%)', 'number'], ['status', 'Estado', 'select', false, STATUS.quote], ['clientTerms', 'Condiciones visibles para el cliente', 'textarea', false, null, 'full'], ['notes', 'Notas internas (no visibles al cliente)', 'textarea', false, null, 'full']
    ],
    invoice: [
      ['title', 'Concepto / asunto', 'text', true], ['number', 'Número de factura', 'text'], ['clientId', 'Cliente', 'client', true], ['workId', 'Obra relacionada', 'work'], ['date', 'Fecha de emisión', 'date'], ['due', 'Fecha de vencimiento', 'date'], ['amount', 'Base imponible (€)', 'number', true], ['taxRate', 'IGIC (%)', 'number'], ['status', 'Estado', 'select', false, STATUS.invoice], ['notes', 'Detalle', 'textarea', false, null, 'full']
    ],
    expense: [
      ['title', 'Concepto del gasto', 'text', true], ['category', 'Categoría', 'select', false, ['Materiales', 'Personal', 'Transporte', 'Herramientas', 'Subcontrata', 'Suministros', 'Otros']], ['vendor', 'Proveedor', 'text'], ['date', 'Fecha', 'date'], ['amount', 'Importe (€)', 'number', true], ['workId', 'Obra relacionada', 'work'], ['paid', 'Estado de pago', 'select', false, ['Pendiente', 'Pagado']], ['notes', 'Notas', 'textarea', false, null, 'full']
    ],
    event: [
      ['title', 'Título', 'text', true], ['date', 'Fecha', 'date', true], ['time', 'Hora', 'time'], ['status', 'Estado de la cita', 'select', false, ['Pendiente', 'Realizada', 'Cancelada']], ['kind', 'Tipo', 'select', false, ['Reunión', 'Llamada', 'Visita de obra', 'Instalación', 'Entrega', 'Otro']], ['owner', 'Responsable', 'team'], ['clientId', 'Cliente', 'client'], ['workId', 'Obra', 'work'], ['island', 'Isla', 'select', false, CANARY_ISLANDS], ['address', 'Dirección de visita', 'text', false, null, 'full'], ['latitude', 'Latitud (opcional)', 'number'], ['longitude', 'Longitud (opcional)', 'number'], ['notes', 'Notas', 'textarea', false, null, 'full']
    ],
    document: [
      ['title', 'Nombre del documento', 'text', true], ['kind', 'Tipo', 'select', false, ['Contrato', 'Plano', 'Foto', 'Permiso', 'Acta', 'Factura', 'Otro']], ['clientId', 'Cliente', 'client'], ['workId', 'Obra relacionada', 'work'], ['notes', 'Notas', 'textarea', false, null, 'full']
    ],
    team: [
      ['name', 'Nombre', 'text', true], ['role', 'Puesto / función', 'text'], ['phone', 'Teléfono', 'tel'], ['email', 'Correo', 'email'], ['active', 'Estado', 'select', false, ['Activo', 'Inactivo']]
    ],
    payment: [
      ['invoiceId', 'Factura', 'invoice', true], ['amount', 'Importe recibido (€)', 'number', true], ['date', 'Fecha del cobro', 'date', true], ['method', 'Método', 'select', false, ['Transferencia', 'Efectivo', 'Tarjeta', 'Domiciliación', 'Otro']], ['notes', 'Notas', 'textarea', false, null, 'full']
    ]
  };
  const TYPE_LABEL = { lead: 'lead', client: 'cliente', work: 'obra', task: 'tarea', quote: 'presupuesto', invoice: 'factura', expense: 'gasto', event: 'cita', document: 'documento', team: 'persona', payment: 'cobro' };
  const TYPE_COLLECTION = { lead: 'leads', client: 'clients', work: 'works', task: 'tasks', quote: 'quotes', invoice: 'invoices', expense: 'expenses', event: 'events', document: 'documents', team: 'team', payment: 'payments' };
  const TYPE_TITLE = { lead: 'Lead', client: 'Cliente', work: 'Obra', task: 'Tarea', quote: 'Presupuesto', invoice: 'Factura', expense: 'Gasto', event: 'Cita / evento', document: 'Documento', team: 'Persona del equipo', payment: 'Registrar cobro' };

  function fieldMarkup(spec, value) {
    const [name, label, kind, required, choices, size] = spec;
    const id = 'f-' + name;
    const req = required ? ' required' : '';
    let control = '';
    if (kind === 'textarea') control = '<textarea id="' + id + '" name="' + name + '"' + req + '>' + esc(value || '') + '</textarea>';
    else if (kind === 'language') control = '<select id="' + id + '" name="' + name + '"><option value="">Sin especificar</option>' +
      Object.entries(CONTACT_LANGUAGES).map(([code, label]) => '<option value="' + code + '"' + (value === code ? ' selected' : '') + '>' + label + '</option>').join('') + '</select>';
    else if (kind === 'select') {
      const list = choices || [];
      const selectedValue = name === 'paid' ? (value === true ? 'Pagado' : value === false ? 'Pendiente' : value) : name === 'active' ? (value === false ? 'Inactivo' : value === true ? 'Activo' : value) : value;
      control = '<select id="' + id + '" name="' + name + '"' + req + '>' + (name === 'island' ? '<option value="">Sin especificar</option>' : '') + list.map(x => '<option value="' + esc(x) + '"' + (String(selectedValue == null ? '' : selectedValue) === String(x) ? ' selected' : '') + '>' + esc(x || 'Sin especificar') + '</option>').join('') + '</select>';
    } else if (kind === 'client') control = '<select id="' + id + '" name="' + name + '"' + req + '>' + optionHtml(data.clients, value, 'Selecciona cliente') + '</select>';
    else if (kind === 'work') control = '<select id="' + id + '" name="' + name + '"' + req + '>' + optionHtml(data.works, value, 'Sin obra asociada') + '</select>';
    else if (kind === 'team') control = '<select id="' + id + '" name="' + name + '"' + req + '>' + optionHtml(personOption(), value, 'Sin asignar') + '</select>';
    else if (kind === 'invoice') control = '<select id="' + id + '" name="' + name + '"' + req + '>' + optionHtml(data.invoices, value, 'Selecciona factura') + '</select>';
    else control = '<input id="' + id + '" name="' + name + '" type="' + kind + '" value="' + esc(value == null ? '' : value) + '"' + (kind === 'number' ? name === 'latitude' ? ' step="0.000001" min="-90" max="90"' : name === 'longitude' ? ' step="0.000001" min="-180" max="180"' : ' step="0.01" min="0"' : '') + req + '>';
    return '<div class="field ' + (size || '') + '"><label for="' + id + '">' + esc(label) + '</label>' + control + '</div>';
  }

  function formFieldsMarkup(type, item, specs) {
    const fields = Array.isArray(specs) ? specs : FIELDS[type] || [];
    const coordinates = fields.filter(spec => ['latitude', 'longitude'].includes(spec[0]));
    const standard = fields.filter(spec => !['latitude', 'longitude'].includes(spec[0]));
    const markup = '<div class="fields">' + standard.map(spec => {
      const field = fieldMarkup(spec, item[spec[0]]);
      if (spec[0] !== 'address' || !coordinates.length) return field;
      return '<div class="address-picker full">' + field + '<div class="location-actions">' +
        '<button type="button" class="btn btn-sm" data-action="lookup-address">Buscar dirección</button>' +
        '<button type="button" class="btn btn-sm" data-action="use-current-location">Usar mi ubicación</button>' +
        '<a class="btn btn-sm" href="' + esc(grafcanViewerUrl(item, item.island)) + '" data-address-map target="_blank" rel="noopener">Ver en GRAFCAN ↗</a></div>' +
        '<p class="hint" role="status" data-address-status></p><button type="button" class="btn btn-primary btn-sm" data-address-result hidden></button>' +
        (type === 'work' ? '<label class="work-location-choice"><input type="checkbox" name="separateAddress"' + (item.separateAddress ? ' checked' : '') + '> Esta obra tiene una dirección distinta a la del cliente</label>' : '') +
        ((type === 'work' || type === 'lead' || type === 'client') ? '<small class="hint">La dirección compartida se actualiza al guardar en las fichas vinculadas.</small>' : '') +
        '<small class="hint">Direcciones: <a href="https://www.scne.es/productos.html#CartoCiudad" target="_blank" rel="noopener">CartoCiudad (CC BY 4.0)</a> e ISTAC. Mapa: GRAFCAN.</small></div>';
    }).join('') + '</div>';
    if (!coordinates.length) return markup;
    const hasCoordinates = coordinates.some(spec => item[spec[0]] != null && item[spec[0]] !== '');
    const title = hasCoordinates ? 'Coordenadas guardadas · ajustar manualmente' : 'Ajustar ubicación manualmente (opcional)';
    return markup + '<details class="manual-coordinates"><summary>' + title + '</summary><p class="hint">Puedes ajustar el punto del mapa escribiendo sus coordenadas.</p><div class="fields">' + coordinates.map(spec => fieldMarkup(spec, item[spec[0]])).join('') + '</div></details>';
  }

  function openForm(type, id, preset) {
    const collection = TYPE_COLLECTION[type];
    if (!collection || !FIELDS[type]) return;
    if (!id && ['work', 'quote', 'invoice'].includes(type) && !data.clients.length) {
      toast('Primero crea un cliente o convierte un lead para poder vincular este registro.', 'bad');
      setView('clients');
      openForm('client');
      return;
    }
    const old = id ? data[collection].find(x => x.id === id) : null;
    const item = Object.assign({}, old || {}, preset || {});
    if (!old) {
      if (['quote', 'invoice'].includes(type)) { item.date = item.date || today; item.taxRate = item.taxRate == null ? data.company.taxRate : item.taxRate; item.status = item.status || (type === 'quote' ? 'Borrador' : 'Borrador'); }
      if (type === 'lead') item.stage = item.stage || 'Nuevo';
      if (type === 'work') { item.status = item.status || 'Pendiente'; item.progress = 0; }
      if (type === 'task') { item.status = item.status || 'Pendiente'; item.priority = item.priority || 'Media'; item.category = item.category || 'General'; }
      if (type === 'expense') { item.date = item.date || today; item.paid = item.paid || 'Pendiente'; }
      if (type === 'event' || type === 'payment') item.date = item.date || today;
      if (type === 'team') item.active = true;
    }
    if (type === 'quote') item.items = quoteItemsForForm(item);
    const hasDetailedLines = type === 'quote' || (type === 'invoice' && Array.isArray(item.items) && item.items.length > 0);
    const fieldContent = type === 'quote' ? quoteFormMarkup(item) : hasDetailedLines
      ? formFieldsMarkup(type, item, FIELDS[type].filter(s => !['amount', 'notes'].includes(s[0]))) + quoteEditorMarkup(item.items, type === 'quote', item.workId) + formFieldsMarkup(type, item, FIELDS[type].filter(s => s[0] === 'notes'))
      : formFieldsMarkup(type, item, FIELDS[type]);
    const documentFields = type === 'document' ? attachmentForm(item) : '';
    const intake = type === 'lead' && item.whatsappIntake ? item.whatsappIntake : null;
    const intakeGuide = intake ? '<section class="whatsapp-intake-guide" aria-label="Resumen del mensaje de WhatsApp"><strong>He preparado este borrador</strong><p><b>Trabajo:</b> ' + esc(intake.summary || 'Sin detalle identificado') + '</p>' + (intake.detected.length ? '<p>' + intake.detected.map(esc).join(' · ') + '</p>' : '<p>Aún no he reconocido nombre, teléfono ni ubicación en el texto.</p>') + (intake.missing.length ? '<p><b>Para completar la ficha:</b> ' + intake.missing.map(esc).join(' ') + '</p><button type="button" class="btn btn-sm" data-action="whatsapp-copy-questions" data-message="' + esc(intake.questionsText) + '">Copiar preguntas para el cliente</button>' : '<p>Ya hay datos básicos; revisa que sean correctos.</p>') + '</section>' : '';
    const title = id ? 'Editar ' + TYPE_LABEL[type] : TYPE_TITLE[type];
    const form = '<div class="modal-backdrop" data-action="backdrop"><section class="modal' + (type === 'quote' ? ' quote-form-modal' : '') + '" role="dialog" aria-modal="true" aria-labelledby="form-title"><div class="modal-head"><h2 id="form-title">' + esc(title) + '</h2><button class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><form id="entity-form" data-type="' + type + '" data-id="' + esc(id || '') + '"><div class="modal-body">' + (type === 'quote' ? '' : '<p class="modal-note">Los campos marcados son necesarios para guardar el registro.</p>') + intakeGuide + documentFields + fieldContent + '</div><div class="modal-foot"><div>' + (id ? '<button type="button" class="btn btn-danger btn-sm" data-action="delete" data-type="' + type + '" data-id="' + esc(id) + '">Eliminar</button>' : '') + '</div>' + (type === 'quote' ? '<p class="quote-footer-total"><span>Total con impuestos</span><strong data-quote-footer-total>0,00 €</strong></p>' : '') + '<div><button type="button" class="btn" data-action="close-modal">Cancelar</button><button type="submit" class="btn btn-primary">' + (type === 'quote' ? 'Guardar presupuesto' : 'Guardar') + '</button></div></div></form></section></div>';
    $('#modal-root').innerHTML = form;
    if (type === 'quote') {
      $('#entity-form').addEventListener('invalid', event => {
        const options = event.target.closest('details');
        if (options) options.open = true;
      }, true);
    }
    if (type === 'document') {
      const inputs = [$('#document-file'), $('#document-camera')];
      const bridge = window.AndroidBridge;
      if (typeof bridge?.requestCameraCapture === 'function') {
        for (const input of inputs) input.addEventListener('click', () => bridge.requestCameraCapture(input.id === 'document-camera'));
      }
      for (const input of inputs) input.addEventListener('change', () => {
        const file = input.files[0];
        if (!file) return;
        inputs.find(other => other !== input).value = '';
        const name = $('#entity-form [name="title"]');
        if (!name.value.trim()) name.value = file.name.replace(/\.[^.]+$/, '');
      });
    }
    if (!old && preset) ['island', 'address', 'latitude', 'longitude', 'clientId'].forEach(name => {
      const input = $('[name="' + name + '"]', $('#entity-form'));
      if (input && preset[name] != null && preset[name] !== '') input.dataset.inherited = 'true';
    });
    if (old && ['work', 'event'].includes(type)) {
      const linkedWork = type === 'event' ? data.works.find(work => work.id === old.workId) : null;
      const linkedClient = data.clients.find(client => client.id === (type === 'work' ? old.clientId : old.clientId || (linkedWork && linkedWork.clientId)));
      const source = type === 'work' ? linkedClient : linkedWork || linkedClient;
      if (source) ['island', 'address', 'latitude', 'longitude'].forEach(name => {
        const input = $('[name="' + name + '"]', $('#entity-form'));
        if (input && sameLinkedValue(name, old[name], source[name])) input.dataset.inherited = 'true';
      });
    }
    if (hasDetailedLines) updateQuoteTotals($('#entity-form'));
    if (type === 'quote') {
      const quoteForm = $('#entity-form');
      const catalogGroup = $('[data-catalog-group]', quoteForm);
      const catalogSearch = $('[data-catalog-search]', quoteForm);
      if (catalogGroup) catalogGroup.value = 'todas';
      if (catalogSearch) catalogSearch.value = '';
      renderQuoteCatalog(quoteForm);
      wireQuoteDraft(quoteForm, old);
    }
    const first = $('#entity-form input, #entity-form select, #entity-form textarea');
    if (first) first.focus({ preventScroll: true });
  }

  function readForm(form) {
    const out = {};
    new FormData(form).forEach((v, k) => { out[k] = String(v).trim(); });
    ['value', 'amount', 'taxRate', 'progress', 'probability', 'latitude', 'longitude'].forEach(k => { if (k in out) out[k] = out[k] === '' ? '' : num(out[k]); });
    if (out.progress != null) out.progress = Math.min(100, Math.max(0, out.progress));
    if (out.paid) out.paid = out.paid === 'Pagado';
    if (out.active) out.active = out.active === 'Activo';
    if (out.owner === '') out.owner = '';
    return out;
  }

  let undoSharedEdit = [];
  function revertSharedEdit() {
    const changes = undoSharedEdit;
    if (!changes.length) return;
    if (changes.some(({ key, before, hash }) => {
      const current = data[key].find(record => record.id === before.id);
      return !current || CORE.fingerprint(current) !== hash;
    })) return toast('Alguno de los registros volvió a cambiar. Ya no se puede deshacer esta edición conjunta.', 'bad');
    if (!confirm('¿Volver a los valores anteriores en los registros vinculados?')) return;
    const time = nowIso();
    if (!commitChange(() => changes.forEach(({ key, before }) => {
      const index = data[key].findIndex(record => record.id === before.id);
      data[key][index] = { ...before, updatedAt: time };
    }))) return;
    undoSharedEdit = [];
    $('#modal-root').innerHTML = '';
    render();
    toast('Cambios vinculados deshechos.', 'good');
  }

  function saveEntity(form, documentValues) {
    const type = form.dataset.type;
    const collection = TYPE_COLLECTION[type];
    const values = Object.assign(readForm(form), documentValues);
    if (!collection) return;
    if (type === 'payment') {
      const invoice = data.invoices.find(x => x.id === values.invoiceId);
      const existingPayment = form.dataset.id ? data.payments.find(payment => payment.id === form.dataset.id) : null;
      const previousAmountOnInvoice = existingPayment && existingPayment.invoiceId === values.invoiceId ? num(existingPayment.amount) : 0;
      if (!invoice || invoice.status === 'Borrador' || values.amount <= 0 || values.amount > outstanding(invoice) + previousAmountOnInvoice + 0.005) {
        toast('Indica un cobro mayor que cero y no superior al saldo pendiente.', 'bad');
        return;
      }
    }
    if (['quote', 'invoice'].includes(type) && $('[data-quote-line-list]', form)) {
      const detailed = quoteItemsFromForm(form);
      if (detailed.error) { toast(detailed.error, 'bad'); return; }
      values.items = detailed.items;
      values.amount = quoteBase(detailed.items);
    }
    if (['quote', 'invoice'].includes(type) && !form.dataset.id) values.taxName = data.company.taxName || 'IGIC';
    if (type === 'invoice' && values.status === 'Pagada') values.status = 'Emitida';
    if (type === 'lead' && values.probability === 0) values.probability = defaultProbability(values.stage);
    if (['task', 'quote', 'invoice', 'event', 'document'].includes(type) && values.workId) {
      const linkedWork = data.works.find(item => item.id === values.workId);
      if (linkedWork) values.clientId = linkedWork.clientId || '';
    }
    const id = form.dataset.id;
    const savedId = id || uid();
    const time = nowIso();
    const index = id ? data[collection].findIndex(x => x.id === id) : -1;
    if (id && index < 0) { toast('No se encontró el registro. Actualiza la lista e inténtalo de nuevo.', 'bad'); return; }
    const previousRecord = id ? clone(data[collection][index]) : null;
    if (['lead', 'client'].includes(type)) {
      if (Boolean(values.contactFrom) !== Boolean(values.contactUntil) || (values.contactFrom && values.contactFrom === values.contactUntil)) {
        toast('Indica dos horas distintas para el horario de contacto o deja ambas vacías.', 'bad');
        return;
      }
      const phone = phoneDigits(values.phone);
      if (phone.length >= 9 && phone !== phoneDigits(previousRecord?.phone)) {
        const linkedClient = previousRecord && (type === 'client' ? previousRecord : clientForLead(previousRecord));
        const linkedIds = new Set([id, linkedClient?.id, ...(linkedClient ? leadsForClient(linkedClient).map(lead => lead.id) : [])]);
        const duplicates = [...data.leads, ...data.clients].filter(row => !linkedIds.has(row.id) && phoneDigits(row.phone) === phone);
        if (duplicates.length && !confirm('El teléfono ya figura en ' + duplicates.map(row => row.company || row.name).join(', ') + '. ¿Guardar de todos modos?')) return;
      }
    }
    if (type === 'work') {
      values.separateAddress = form.elements.namedItem('separateAddress').checked;
      if (previousRecord?.delivery?.act) { values.status = 'Entregada'; values.progress = 100; }
      else if (values.status === 'Entregada') {
        toast('Abre Entrega y conformidad en la ficha de la obra para registrar la entrega.', 'bad');
        return;
      }
    }
    const confirmedPoint = form.dataset.confirmedAddress === values.address && form.dataset.confirmedIsland === (values.island || '');
    if (previousRecord && !confirmedPoint && ['lead', 'client', 'work', 'event'].includes(type)
      && (!sameLocationValue('address', previousRecord.address, values.address) || !sameLocationValue('island', previousRecord.island, values.island))) {
      ['latitude', 'longitude'].forEach(field => {
        if (sameLocationValue(field, previousRecord[field], values[field])) values[field] = '';
      });
    }
    if (type === 'work' && (!previousRecord || previousRecord.clientId !== values.clientId)) {
      const client = data.clients.find(item => item.id === values.clientId);
      values.sourceLeadId = client?.sourceLeadId || '';
      if (previousRecord && !values.separateAddress) Object.assign(values, locationValues(client));
      if (!previousRecord && client && !values.address && !siteCoordinates(values) && !values.separateAddress) {
        Object.assign(values, locationValues(client));
      }
    }
    const sharedCollections = ['lead', 'client', 'work'].includes(type) ? ['leads', 'clients', 'works', 'tasks', 'events', 'quotes', 'invoices', 'documents', 'expenses'] : [];
    const beforeSharedEdit = sharedCollections.length ? Object.fromEntries(sharedCollections.map(key => [key, clone(data[key])])) : null;
    let linkedDataUpdated = false;
    if (!commitChange(() => {
      if (id) {
        data[collection][index] = Object.assign({}, data[collection][index], values, { updatedAt: time });
        if (type === 'lead') linkedDataUpdated = syncLeadRelatedData(data.leads[index], previousRecord, time) || linkedDataUpdated;
        if (type === 'client') linkedDataUpdated = syncClientRelatedData(data.clients[index], previousRecord, time) || linkedDataUpdated;
        if (type === 'work') {
          if (!sameLinkedValue('budget', previousRecord.budget, data.works[index].budget)) data.works[index].budgetSourceQuoteId = '';
          linkedDataUpdated = syncWorkRelatedData(data.works[index], previousRecord, time) || linkedDataUpdated;
          linkedDataUpdated = syncLocationFromWork(data.works[index], previousRecord, time) || linkedDataUpdated;
        }
        if (type === 'quote') {
          const current = data.quotes[index];
          const previous = quoteSnapshot(previousRecord);
          if (JSON.stringify(previous) !== JSON.stringify(quoteSnapshot(current))) {
            current.revisions = [{ at: time, snapshot: previous }, ...(Array.isArray(previousRecord.revisions) ? previousRecord.revisions : [])].slice(0, 20);
          }
          linkedDataUpdated = syncQuoteRelatedData(current, previousRecord, time) || linkedDataUpdated;
        }
      }
      else {
        const created = Object.assign({ id: savedId, createdAt: time, updatedAt: time }, values);
        data[collection].unshift(created);
        if (type === 'work') linkedDataUpdated = syncLocationFromWork(created, null, time);
      }
    })) return;
    $('#modal-root').innerHTML = '';
    if (type === 'quote') {
      try { localStorage.removeItem(quoteDraftKey(form)); } catch (_) { /* Optional draft storage. */ }
    }
    const destination = { lead: 'leads', client: 'clients', work: 'works', task: 'tasks', quote: 'quotes', invoice: 'finance', expense: 'finance', event: 'agenda', document: 'documents', team: 'settings', payment: 'finance' }[type] || view;
    if (type === 'team') settingsTab = 'equipo';
    setView(form.dataset.returnToWork ? 'works' : destination);
    renderDetail(form.dataset.returnToWork ? 'work' : type, form.dataset.returnToWork || savedId);
    if (linkedDataUpdated && beforeSharedEdit) {
      undoSharedEdit = sharedCollections.flatMap(key => beforeSharedEdit[key].flatMap(before => {
        const after = data[key].find(record => record.id === before.id);
        return after?.updatedAt === time && CORE.fingerprint(before) !== CORE.fingerprint(after) ? [{ key, before, hash: CORE.fingerprint(after) }] : [];
      }));
      if (undoSharedEdit.length) renderDetail(form.dataset.returnToWork ? 'work' : type, form.dataset.returnToWork || savedId);
    }
    toast((id ? 'Cambios guardados' : 'Registro creado') + ' correctamente.' + (linkedDataUpdated ? ' Los datos relacionados también se actualizaron.' : ''), 'good');
  }

  function removeEntity(type, id) {
    const collection = TYPE_COLLECTION[type];
    if (!collection || !confirm('¿Eliminar este ' + TYPE_LABEL[type] + '? Esta acción no se puede deshacer.')) return;
    const record = data[collection].find(x => x.id === id);
    if (!record) return;
    if (!commitChange(() => {
      data[collection] = data[collection].filter(x => x.id !== id);
      data._meta.deleted[collection] = data._meta.deleted[collection] || {};
      data._meta.deleted[collection][id] = Date.now();
      if (type === 'invoice') {
        const invoicePayments = data.payments.filter(p => p.invoiceId === id);
        data._meta.deleted.payments = data._meta.deleted.payments || {};
        invoicePayments.forEach(p => { data._meta.deleted.payments[p.id] = Date.now(); });
        data.payments = data.payments.filter(p => p.invoiceId !== id);
      }
    })) return;
    $('#modal-root').innerHTML = '';
    render();
    toast('Registro eliminado.', 'good');
  }

  function moveRecord(type, id, status) {
    const record = type === 'lead' ? data.leads.find(item => item.id === id) : type === 'work' ? data.works.find(item => item.id === id) : type === 'task' ? data.tasks.find(item => item.id === id) : null;
    const allowed = STATUS[type];
    if (!record || !allowed || !allowed.includes(status)) return;
    if (type === 'work' && (status === 'Entregada' || record.delivery?.act)) {
      toast('El estado de entrega se gestiona desde Entrega y conformidad.', 'bad');
      return;
    }
    const field = type === 'lead' ? 'stage' : 'status';
    if (record[field] === status) return;
    if (commitChange(() => {
      record[field] = status;
      if (type === 'lead' && status === 'Ganado' && !record.probability) record.probability = 100;
      if (type === 'work' && status === 'Terminada') record.progress = 100;
      record.updatedAt = nowIso();
    })) {
      render();
      toast((type === 'lead' ? 'Lead' : type === 'task' ? 'Tarea' : 'Obra') + ' movido a «' + status + '».', 'good');
    }
  }

  function toBase64Utf8(content) {
    const bytes = content instanceof Uint8Array ? content : new TextEncoder().encode(String(content));
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(offset, offset + 0x8000));
    }
    return btoa(binary);
  }
  function download(name, content, type) {
    const run = () => downloadNow(name, content, type);
    const result = downloadQueue.then(run, run);
    downloadQueue = result.then(() => undefined, () => undefined);
    return result;
  }
  function downloadNow(name, content, type) {
    const mime = type || 'application/octet-stream';
    const encoded = toBase64Utf8(content);
    if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
      const requestId = String(Date.now()) + String(++saveRequestSequence).padStart(5, '0');
      return new Promise(resolve => {
        pendingNativeSaves.set(requestId, resolve);
        try { window.AndroidBridge.saveFile(encoded, name, mime, requestId); }
        catch (_) { pendingNativeSaves.delete(requestId); resolve(false); }
      });
    }
    if (window.GestionClientesDesktopBridge && typeof window.GestionClientesDesktopBridge.saveFile === 'function') {
      return window.GestionClientesDesktopBridge.saveFile(name, mime, encoded).then(Boolean).catch(() => false);
    }
    const blob = new Blob([content], { type: type || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return Promise.resolve(true);
  }
  async function backup() {
    const missingAttachments = [];
    const snapshot = await portableBackupData({ missingAttachments });
    const payload = { app: 'Gestión Clientes', exportedAt: nowIso(), data: snapshot };
    const partial = missingAttachments.length > 0;
    if (partial) {
      const names = missingAttachments.map(file => file.name).join('\n');
      if (!confirm('No se pudieron incluir estos archivos:\n' + names + '\n\n¿Descargar una copia parcial con los demás datos?')) return;
      payload.missingAttachments = missingAttachments;
    }
    const name = 'gestion-clientes-copia-' + (partial ? 'parcial-' : '') + today + '.json';
    const saved = await download(name, JSON.stringify(payload, null, 2), 'application/json');
    toast(saved ? (partial ? 'Copia parcial guardada. El JSON enumera los adjuntos pendientes.' : 'Copia de seguridad guardada.') : 'No se guardó la copia de seguridad.', saved && !partial ? 'good' : 'bad');
  }
  async function restoreFile(file) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const inspected = CORE.inspectBackup(parsed);
      if (!inspected.valid) throw new Error(inspected.error);
      const recordCount = Object.values(inspected.counts).reduce((sum, count) => sum + count, 0);
      const countSummary = Object.entries(inspected.counts).filter(([, count]) => count).map(([name, count]) => count + ' ' + name).join(', ') || 'ningún registro';
      if (cloudUser && !canUseCloudData(cloudUser)) return toast(accountMismatch, 'bad');
      const cloudText = cloudUser ? ' La nube conectada también se reemplazará con esta copia y se sincronizará en tus otros dispositivos.' : '';
      const omitted = inspected.wrapped && Array.isArray(parsed.missingAttachments) ? parsed.missingAttachments.length : 0;
      const partialText = omitted ? ' Esta copia parcial dejó fuera ' + omitted + ' adjunto(s).' : '';
      if (!confirm('La copia contiene ' + recordCount + ' registros (' + countSummary + '). Se sustituirán los datos locales.' + cloudText + partialText + '\n\nAntes descargaré una copia de seguridad del estado actual. ¿Continuar?')) return;
      const safety = { app: 'Gestión Clientes', exportedAt: nowIso(), reason: 'Antes de restaurar ' + (file.name || ''), data: await portableBackupData() };
      const safetySaved = await download('gestion-clientes-antes-de-restaurar-' + today + '.json', JSON.stringify(safety, null, 2), 'application/json');
      if (!safetySaved) return toast('No se sustituyeron los datos porque no se guardó la copia de seguridad previa.', 'bad');
      const previousData = data;
      const previousRecoveryState = storageRecoveryRequired;
      data = normalize(inspected.data);
      storageRecoveryRequired = false;
      replaceCloudOnNextSync = !!cloudUser;
      try {
        if (replaceCloudOnNextSync) localStorage.setItem(KEY + '_replace_cloud_pending', '1');
        else localStorage.removeItem(KEY + '_replace_cloud_pending');
      } catch (_) {}
      if (!save(false)) {
        data = previousData;
        storageRecoveryRequired = previousRecoveryState;
        replaceCloudOnNextSync = false;
        try { localStorage.removeItem(KEY + '_replace_cloud_pending'); } catch (_) {}
        return;
      }
      if (storageRecoveryRequired) return;
      if (cloudUser) syncCloud(true);
      render();
      toast('Copia restaurada. Se sustituyeron ' + recordCount + ' registros locales' + (cloudUser ? ' y se actualizará la copia de nube.' : '.'), 'good');
    } catch (error) {
      toast(error && error.message || 'El archivo no contiene una copia válida.', 'bad');
    } finally {
      const input = $('#restore-input');
      if (input) input.value = '';
    }
  }
  function csvEscape(v) { let s = String(v == null ? '' : v); if (/^[\s]*[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }
  function csvFor(collection) {
    const rows = data[collection] || [];
    if (!rows.length) return '\ufeffSin registros\n';
    const keys = Array.from(new Set(rows.flatMap(x => Object.keys(x).filter(k => !['id', 'createdAt', 'updatedAt'].includes(k)))));
    return '\ufeff' + [keys.map(csvEscape).join(';')].concat(rows.map(x => keys.map(k => {
      if (k === 'clientId') return csvEscape(selected(data.clients, x[k]));
      if (k === 'workId') return csvEscape(workName(x[k]));
      if (k === 'owner') return csvEscape(teamName(x[k]));
      if (k === 'attachment') return csvEscape(x[k]?.name || '');
      if (k === 'activityLog') return csvEscape(JSON.stringify(x[k] || []));
      if (x[k] && typeof x[k] === 'object') return csvEscape(JSON.stringify(x[k]));
      return csvEscape(x[k]);
    }).join(';'))).join('\r\n');
  }
  async function exportAll() {
    const collections = COLLECTIONS.filter(collection => data[collection].length);
    if (!collections.length) return toast('No hay registros para exportar.', 'bad');
    for (let index = 0; index < collections.length; index++) {
      const collection = collections[index];
      const saved = await download('gestion-clientes-' + collection + '-' + today + '.csv', csvFor(collection), 'text/csv;charset=utf-8');
      if (!saved) return toast('Exportación detenida en ' + collection + '. Se guardaron ' + index + ' de ' + collections.length + ' archivos.', 'bad');
    }
    toast('Exportación completa: ' + collections.length + ' archivos CSV guardados.', 'good');
  }
  async function exportReport() {
    const groups = [
      ['Leads', data.leads], ['Clientes', data.clients], ['Obras', data.works], ['Tareas', data.tasks], ['Presupuestos', data.quotes], ['Facturas', data.invoices], ['Cobros', data.payments], ['Gastos', data.expenses]
    ];
    let lines = ['Sección;Registro;Estado;Relacionado;Importe;Fecha'];
    groups.forEach(([name, rows]) => rows.forEach(x => lines.push([name, x.name || x.title || x.number || '', x.stage || x.status || '', selected(data.clients, x.clientId) || workName(x.workId) || '', x.amount == null ? '' : x.amount, x.date || x.due || x.createdAt || ''].map(csvEscape).join(';'))));
    const saved = await download('gestion-clientes-informe-' + today + '.csv', '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    toast(saved ? 'Informe CSV guardado.' : 'No se pudo guardar el informe CSV.', saved ? 'good' : 'bad');
  }

  function handleAction(target) {
    const action = target.dataset.action;
    if (handleAparienciaAction(action, target) ||
      handlePresupuestosAction(action, target) ||
      handleClientesObrasAction(action, target) ||
      handleAsistenteAction(action, target) ||
      handleDocumentosAction(action, target) ||
      handleEntregasAction(action, target) ||
      handleUbicacionesAction(action, target) ||
      handleDocumentosClienteAction(action, target) ||
      handleFacturasAction(action, target) ||
      handleAgendaAction(action, target) ||
      handleContactosAction(action, target) ||
      handleNubeAction(action, target)) return;
    if (action === 'open-sidebar') { $('#sidebar').classList.add('open'); return; }
    if (action === 'close-sidebar') { $('#sidebar').classList.remove('open'); return; }
    if (action === 'close-modal') { $('#modal-root').innerHTML = ''; if (cloudRefreshPending) render(); return; }
    if (action === 'backdrop' && target === $('.modal-backdrop')) { $('#modal-root').innerHTML = ''; if (cloudRefreshPending) render(); return; }
    if (action === 'new') { openForm(target.dataset.type, null, { category: target.dataset.category, kind: target.dataset.kind }); return; }
    if (action === 'edit') { openForm(target.dataset.type, target.dataset.id); return; }
    if (action === 'delete') { removeEntity(target.dataset.type, target.dataset.id); return; }
    if (action === 'detail') { closeGlobalSearch(true); renderDetail(target.dataset.type, target.dataset.id); $('#sidebar').classList.remove('open'); return; }
    if (action === 'undo-shared-edit') { revertSharedEdit(); return; }
    if (action === 'toggle-view-mode') { const key = target.dataset.listKey; if (key && viewModes[key]) { viewModes[key] = target.dataset.viewMode === 'board' ? 'board' : 'list'; render(); } return; }
    if (action === 'settings-tab') { settingsTab = target.dataset.tab || 'empresa'; if (view !== 'settings') { setView('settings'); return; } updateNavigationState(); render(); return; }
    if (action === 'backup') { backup(); return; }
    if (action === 'restore') { $('#restore-input').click(); return; }
    if (action === 'export-all') { exportAll(); return; }
    if (action === 'export-report') { exportReport(); return; }
    if (action === 'toggle-theme') { toggleTheme(); return; }
    const viewButton = target.closest('[data-view]');
    if (viewButton) setView(viewButton.dataset.view);
  }

  document.addEventListener('click', (event) => {
    if (Date.now() < suppressKanbanClickUntil && event.target.closest('.kanban-card')) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (event.target.closest('.document-link')) return;
    if (!event.target.closest('.global-search')) closeGlobalSearch(false);
    const nav = event.target.closest('[data-view]');
    if (nav) { event.preventDefault(); setView(nav.dataset.view); return; }
    const target = event.target.closest('[data-action]');
    if (target) {
      // A submit button has no data-action of its own, so its closest action
      // ancestor is the backdrop. Ignore clicks within the modal itself.
      if (target.dataset.action === 'backdrop' && event.target !== target) return;
      handleAction(target);
    }
  });
  document.addEventListener('dragstart', event => {
    const card = event.target.closest && event.target.closest('[data-drag-type][data-drag-id]');
    if (!card || !card.closest('.kanban-board')) return;
    activeDrag = { type: card.dataset.dragType, id: card.dataset.dragId };
    card.classList.add('is-dragging');
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', card.dataset.dragType + '|' + card.dataset.dragId);
    }
  });
  document.addEventListener('dragover', event => {
    const column = event.target.closest && event.target.closest('[data-drop-type][data-drop-status]');
    if (!column || !activeDrag || column.dataset.dropType !== activeDrag.type) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    column.classList.add('is-drop-target');
  });
  document.addEventListener('dragleave', event => {
    const column = event.target.closest && event.target.closest('[data-drop-type][data-drop-status]');
    if (column && (!event.relatedTarget || !column.contains(event.relatedTarget))) column.classList.remove('is-drop-target');
  });
  document.addEventListener('drop', event => {
    const column = event.target.closest && event.target.closest('[data-drop-type][data-drop-status]');
    if (!column) return;
    event.preventDefault();
    column.classList.remove('is-drop-target');
    const payload = event.dataTransfer && event.dataTransfer.getData('text/plain').split('|');
    const dropped = activeDrag || (payload && payload.length === 2 ? { type: payload[0], id: payload[1] } : null);
    activeDrag = null;
    if (dropped && dropped.type === column.dataset.dropType) moveRecord(dropped.type, dropped.id, column.dataset.dropStatus);
  });
  document.addEventListener('dragend', event => {
    const card = event.target.closest && event.target.closest('[data-drag-type][data-drag-id]');
    if (card) card.classList.remove('is-dragging');
    $$('.kanban-column.is-drop-target').forEach(column => column.classList.remove('is-drop-target'));
    activeDrag = null;
  });
  document.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const handle = event.target.closest && event.target.closest('.kanban-drag-handle');
    const card = handle && handle.closest('.kanban-card[data-drag-type][data-drag-id]');
    if (!card) return;
    touchDrag = { card, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, type: card.dataset.dragType, id: card.dataset.dragId, started: false, column: null, ghost: null };
    if (handle.setPointerCapture) handle.setPointerCapture(event.pointerId);
  });
  document.addEventListener('pointermove', event => {
    if (!touchDrag || event.pointerId !== touchDrag.pointerId) return;
    const deltaX = event.clientX - touchDrag.startX;
    const deltaY = event.clientY - touchDrag.startY;
    if (!touchDrag.started && Math.hypot(deltaX, deltaY) < 9) return;
    if (!touchDrag.started) {
      touchDrag.started = true;
      touchDrag.card.classList.add('is-dragging');
      const title = $('.kanban-card-open strong', touchDrag.card);
      const ghost = document.createElement('div');
      ghost.className = 'kanban-drag-ghost';
      ghost.textContent = title ? title.textContent : 'Mover registro';
      document.body.appendChild(ghost);
      touchDrag.ghost = ghost;
    }
    if (event.cancelable) event.preventDefault();
    if (touchDrag.ghost) { touchDrag.ghost.style.left = (event.clientX + 14) + 'px'; touchDrag.ghost.style.top = (event.clientY + 14) + 'px'; }
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const column = element && element.closest('[data-drop-type][data-drop-status]');
    if (touchDrag.column && touchDrag.column !== column) touchDrag.column.classList.remove('is-drop-target');
    touchDrag.column = column && column.dataset.dropType === touchDrag.type ? column : null;
    if (touchDrag.column) touchDrag.column.classList.add('is-drop-target');
  }, { passive: false });
  function finishTouchDrag(event, shouldMove) {
    if (!touchDrag || (event && event.pointerId !== touchDrag.pointerId)) return;
    const drag = touchDrag;
    if (shouldMove && drag.started && event) {
      const element = document.elementFromPoint(event.clientX, event.clientY);
      const finalColumn = element && element.closest('[data-drop-type][data-drop-status]');
      drag.column = finalColumn && finalColumn.dataset.dropType === drag.type ? finalColumn : null;
    }
    touchDrag = null;
    if (drag.card) drag.card.classList.remove('is-dragging');
    if (drag.column) drag.column.classList.remove('is-drop-target');
    if (drag.ghost) drag.ghost.remove();
    if (drag.started) {
      suppressKanbanClickUntil = Date.now() + 550;
      if (shouldMove && drag.column) moveRecord(drag.type, drag.id, drag.column.dataset.dropStatus);
    }
  }
  document.addEventListener('pointerup', event => finishTouchDrag(event, true));
  document.addEventListener('pointercancel', event => finishTouchDrag(event, false));
  document.addEventListener('submit', (event) => {
    if (event.target.id === 'whatsapp-import' || event.target.id === 'inbox-create') { event.preventDefault(); saveInboxForm(event.target); }
    else if (event.target.matches('.inbox-composer')) event.preventDefault();
    else if (event.target.id === 'entity-form') {
      event.preventDefault();
      if (event.target.dataset.type === 'document') saveDocumentForm(event.target);
      else saveEntity(event.target);
    }
    else if (event.target.id === 'activity-form') { event.preventDefault(); saveActivity(event.target); }
    else if (event.target.id === 'solar-config-form') { event.preventDefault(); saveSolarConfiguration(event.target).catch(error => toast(error && error.message || 'No se pudo guardar la configuración PVGIS.', 'bad')); }
    else if (event.target.id === 'branding-form') {
      event.preventDefault();
      const branding = readBrandingDraft(event.target);
      if (commitChange(() => {
        data.company.branding = branding;
        data._meta.companyUpdated = Date.now();
      })) { brandLogoDraft = branding.logoData; render(); toast('Identidad de marca guardada y sincronizada con tus datos.', 'good'); }
    }
    else if (event.target.id === 'company-form') {
      event.preventDefault();
      const companyValues = {};
      new FormData(event.target).forEach((v, k) => { companyValues[k] = String(v).trim(); });
      companyValues.taxName = 'IGIC';
      companyValues.taxRate = num(companyValues.taxRate);
      ['laborOfficialCost', 'laborHelperCost'].forEach(key => { companyValues[key] = companyValues[key] === '' ? '' : num(companyValues[key]); });
      if (commitChange(() => {
        Object.assign(data.company, companyValues);
        data._meta.companyUpdated = Date.now();
      })) { render(); toast('Datos de empresa guardados.', 'good'); }
    } else if (event.target.id === 'cloud-form') {
      event.preventDefault();
      const mode = event.submitter && event.submitter.dataset.cloudMode || 'login';
      cloudLogin(event.target, mode);
    }
  });
  document.addEventListener('input', (event) => {
    if (event.target.matches("[data-contact-message]")) {
      const link = $('[data-kind="WhatsApp"]', event.target.closest('[data-contact-group]'));
      if (link) {
        const url = new URL(link.href);
        const message = event.target.value.trim();
        if (message) url.searchParams.set('text', message);
        else url.searchParams.delete('text');
        link.href = url;
      }
      return;
    }
    if (event.target.form && event.target.form.id === 'branding-form') {
      if (['primaryColor', 'secondaryColor'].includes(event.target.name)) {
        const primary = $('[name="primaryColor"]', event.target.form).value.toUpperCase();
        const secondary = $('[name="secondaryColor"]', event.target.form).value.toUpperCase();
        const match = BRAND_PALETTES.find(item => item.primary === primary && item.secondary === secondary);
        $('[name="palette"]', event.target.form).value = match ? match.id : 'custom';
      }
      updateBrandingPreview();
    }
    if (event.target.matches('[data-catalog-search]')) renderQuoteCatalog(event.target.form);
    if (event.target.matches('[data-solar-bundle-power]')) event.target.dataset.userSet = 'true';
    if (event.target.id === 'global-search-input') renderGlobalSearch(event.target.value);
    if (event.target.id === 'search-input') {
      searchText = event.target.value;
      const caret = event.target.selectionStart;
      render();
      const input = $('#search-input');
      if (input) { input.focus(); input.setSelectionRange(caret, caret); }
    }
    if (event.target.matches('[data-quote-field="unit"]')) event.target.dataset.autoUnit = 'false';
    if (event.target.matches('[data-quote-field="unitCost"]')) {
      const row = event.target.closest('.quote-line-card');
      const source = row && $('[data-quote-field="unitCostSource"]', row);
      if (source) source.value = 'Coste manual editado en este presupuesto';
    }
    if (event.target.form && event.target.form.id === 'entity-form' && ['address', 'latitude', 'longitude'].includes(event.target.name)) {
      if (event.target.name === 'address' && event.target.form.dataset.confirmedAddress !== undefined &&
          event.target.value !== event.target.form.dataset.confirmedAddress) {
        delete event.target.form.dataset.confirmedAddress;
        ['latitude', 'longitude'].forEach(name => { event.target.form.elements.namedItem(name).value = ''; });
      }
      event.target.dataset.inherited = 'false';
      if (event.target.name === 'address') ['latitude', 'longitude'].forEach(name => {
        const coordinate = $('[name="' + name + '"]', event.target.form);
        if (coordinate && coordinate.dataset.inherited === 'true') {
          coordinate.value = '';
          coordinate.dataset.inherited = 'false';
        }
      });
    }
    if (event.target.form && event.target.form.id === 'entity-form' && $('[data-quote-line-list]', event.target.form)) updateQuoteTotals(event.target.form);
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'reminder-time' && /^([01]\d|2[0-3]):[0-5]\d$/.test(event.target.value)) {
      reminderSettings.time = event.target.value;
      persistReminderSettings();
      queueReminderRefresh();
      return;
    }
    if (event.target.id === 'coelca-cost-file') {
      const file = event.target.files && event.target.files[0];
      const includesTax = $('[data-coelca-tax-mode]') && $('[data-coelca-tax-mode]').value === 'gross';
      event.target.value = '';
      if (file) importCoelcaCostFile(file, includesTax);
      return;
    }
    if (event.target.id === 'brand-logo-file') {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      readImageAsBrandLogo(file).then(logoData => { brandLogoDraft = logoData; updateBrandingPreview(); toast('Logo preparado. Guarda la identidad para aplicarlo.', 'good'); })
        .catch(error => { event.target.value = ''; toast(error.message || 'No se pudo preparar el logo.', 'bad'); });
      return;
    }
    if (event.target.matches('[data-catalog-group]')) { renderQuoteCatalog(event.target.form); return; }
    if (event.target.id === 'portal-share-language') { updateQuoteShareModal(event.target.value); return; }
    if (event.target.id === 'filter-select') { filterValue = event.target.value; render(); }
    if (event.target.id === 'island-filter') { islandFilter = event.target.value || 'all'; render(); }
    if (event.target.dataset.moveType) { moveRecord(event.target.dataset.moveType, event.target.dataset.id, event.target.value); return; }
    if (event.target.form && event.target.form.id === 'entity-form' && event.target.name === 'island') {
      const form = event.target.form;
      if (form.dataset.confirmedAddress !== undefined && event.target.value !== form.dataset.confirmedIsland) {
        delete form.dataset.confirmedAddress;
        ['latitude', 'longitude'].forEach(name => { form.elements.namedItem(name).value = ''; });
      }
      event.target.dataset.inherited = 'false';
      ['latitude', 'longitude'].forEach(name => {
        const coordinate = $('[name="' + name + '"]', event.target.form);
        if (coordinate && coordinate.dataset.inherited === 'true') {
          coordinate.value = '';
          coordinate.dataset.inherited = 'false';
        }
      });
    }
    if (event.target.form && event.target.form.id === 'entity-form' && event.target.name === 'workId') {
      const powerInput = $('[data-solar-bundle-power]', event.target.form);
      if (powerInput && powerInput.dataset.userSet !== 'true') powerInput.value = quotePowerForWork(event.target.value) || 5;
    }
    if (event.target.form && event.target.form.id === 'entity-form' && ['clientId', 'workId'].includes(event.target.name)) inheritSiteFields(event.target.form, event.target.name);
    if (event.target.id === 'restore-input') restoreFile(event.target.files && event.target.files[0]);
    if (event.target.matches('[data-solar-import]')) {
      const file = event.target.files && event.target.files[0];
      const workId = event.target.dataset.workId;
      event.target.value = '';
      importSolarResult(file, workId);
    }
    if (event.target.matches('[data-quote-field="category"]')) {
      const row = event.target.closest('.quote-line-card');
      const unit = row && $('[data-quote-field="unit"]', row);
      if (unit && unit.dataset.autoUnit !== 'false') unit.value = quoteDefaultUnit(event.target.value);
    }
    if (event.target.form && event.target.form.id === 'entity-form' && $('[data-quote-line-list]', event.target.form)) updateQuoteTotals(event.target.form);
  });
  document.addEventListener('focusin', event => {
    if (event.target.id === 'global-search-input' && event.target.value.trim()) renderGlobalSearch(event.target.value);
  });
  document.addEventListener('keydown', event => {
    const search = $('#global-search-input');
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      search.focus();
      search.select();
      renderGlobalSearch(search.value);
      return;
    }
    if (event.key === 'Escape' && (event.target === search || (event.target.closest && event.target.closest('.global-search-results')))) { closeGlobalSearch(false); search.focus(); return; }
    if (event.target === search && event.key === 'ArrowDown') {
      const first = $('.global-search-result');
      if (first) { event.preventDefault(); first.focus(); }
      return;
    }
    if (event.target.classList && event.target.classList.contains('global-search-result')) {
      const options = $$('.global-search-result');
      const index = options.indexOf(event.target);
      if (event.key === 'ArrowDown' && options[index + 1]) { event.preventDefault(); options[index + 1].focus(); return; }
      if (event.key === 'ArrowUp') { event.preventDefault(); (options[index - 1] || search).focus(); return; }
    }
    if (event.target === search && event.key === 'Enter') {
      const first = $('.global-search-result');
      if (first) { event.preventDefault(); first.click(); }
    }
  });
  $('#menu-toggle').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  startCloudSync();
  window.__gestionClientesNativeSaveResult = (requestId, saved) => {
    const resolve = pendingNativeSaves.get(String(requestId));
    if (resolve) {
      pendingNativeSaves.delete(String(requestId));
      resolve(!!saved);
    } else if (!saved) toast('No se guardó el archivo.', 'bad');
  };
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    let updateWaiting = false;
    let refreshingForUpdate = false;
    let updateNoticeShown = false;
    const hasUnsubmittedChanges = () => $$('input,textarea,select').some(control => {
      if (control.disabled) return false;
      if (control.type === 'file') return Boolean(control.files && control.files.length);
      if (control.type === 'checkbox' || control.type === 'radio') return control.checked !== control.defaultChecked;
      if (control.tagName === 'SELECT') return Array.from(control.options).some(option => option.selected !== option.defaultSelected);
      return control.value !== control.defaultValue;
    });
    const refreshAfterUpdateWhenSafe = () => {
      if (!updateWaiting || refreshingForUpdate || document.hidden) return;
      if (hasUnsubmittedChanges()) {
        if (!updateNoticeShown) {
          updateNoticeShown = true;
          toast('Hay una actualización lista. Se aplicará al terminar tus cambios.', 'good');
        }
        return;
      }
      refreshingForUpdate = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!navigator.serviceWorker.controller || refreshingForUpdate) return;
      updateWaiting = true;
      setTimeout(refreshAfterUpdateWhenSafe, 350);
    });
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then(registration => registration.update())
      .catch(err => console.warn('No se pudo activar el modo sin conexión.', err));
    setInterval(refreshAfterUpdateWhenSafe, 3000);
  }
  const {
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
  } = window.GestionClientesModules.agenda(shared);

  window.__ivoryAndroidRefreshNotifications = () => { refreshReminderSettings(); reminderHeartbeat(); };
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || !event.data || event.data.type !== 'gestion-clientes-whatsapp-share' || typeof event.data.text !== 'string') return;
    window.__gcReceiveWhatsAppShare(event.data.text);
  });
  window.addEventListener('focus', reminderHeartbeat);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reminderHeartbeat(); });
  setInterval(reminderHeartbeat, 30_000);
  queueReminderRefresh();

  applyTheme();
  updateNavigationState();
  render();
  if (storageRecoveredFromBridge) setTimeout(() => toast('Se recuperaron los datos desde la copia segura de este dispositivo.', 'good'), 250);
  if (storageRecoveryRequired) setTimeout(() => toast('Los datos necesitan recuperación. Restaura una copia JSON válida antes de editar.', 'bad'), 250);
  migrateInbox();
  initCloud();
})();
