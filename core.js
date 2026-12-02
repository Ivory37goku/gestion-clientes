(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GestionClientesCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const COLLECTIONS = ['leads', 'clients', 'works', 'tasks', 'quotes', 'invoices', 'payments', 'expenses', 'events', 'documents', 'team', 'inbox'];
  const REQUIRED_BACKUP_COLLECTIONS = ['leads', 'clients', 'works', 'tasks', 'quotes', 'invoices'];

  function migrateInboxEntries(threads) {
    if (!Array.isArray(threads)) return [];
    const entries = [];
    for (const thread of threads) {
      if (!thread || !thread.id || !['lead', 'client'].includes(thread.type) || !thread.contactId || !Array.isArray(thread.messages)) continue;
      const createdAt = '2000-01-01T00:00:00.000Z';
      const contact = { type: thread.type, contactId: thread.contactId };
      entries.push({ ...contact, id: 'legacy-thread:' + thread.id, createdAt });
      thread.messages.forEach((message, index) => {
        if (!message || typeof message.text !== 'string' || !message.text.trim()) return;
        entries.push({ ...contact, id: 'legacy-message:' + thread.id + ':' + index,
          createdAt: new Date(Date.parse(createdAt) + index + 1).toISOString(), text: message.text, draft: Boolean(message.draft) });
      });
    }
    return entries;
  }

  function onboardingChecklist(company, leads, clients, works) {
    const companyName = company && typeof company.name === 'string' ? company.name.trim() : '';
    const hasContact = (Array.isArray(leads) && leads.length > 0) || (Array.isArray(clients) && clients.length > 0);
    const hasWork = Array.isArray(works) && works.length > 0;
    const steps = [
      { id: 'company', label: 'Configura los datos de tu empresa', complete: !!companyName },
      { id: 'contact', label: 'Registra un lead o cliente', complete: hasContact },
      { id: 'work', label: 'Crea tu primera obra', complete: hasWork }
    ];
    const completed = steps.filter(step => step.complete).length;
    return { steps, completed, total: steps.length, nextStep: steps.find(step => !step.complete)?.id || null };
  }

  function inspectBackup(value) {
    const wrapped = value && typeof value === 'object' && !Array.isArray(value)
      && value.app === 'Gestión Clientes' && value.data && typeof value.data === 'object';
    const candidate = wrapped ? value.data : value;
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      return { valid: false, error: 'El archivo no contiene datos de Gestión Clientes.' };
    }
    if (candidate.version !== 1 || !candidate.company || typeof candidate.company !== 'object' || Array.isArray(candidate.company)) {
      return { valid: false, error: 'El archivo no tiene una versión de datos compatible.' };
    }
    const missing = REQUIRED_BACKUP_COLLECTIONS.filter(name => !Array.isArray(candidate[name]));
    if (missing.length) return { valid: false, error: 'Faltan colecciones necesarias: ' + missing.join(', ') + '.' };
    if (COLLECTIONS.some(name => Array.isArray(candidate[name]) && candidate[name].some(row => !row || typeof row !== 'object' || row.id == null))) {
      return { valid: false, error: 'Hay registros sin identificador y no se puede restaurar con seguridad.' };
    }
    const counts = Object.fromEntries(COLLECTIONS.map(name => [name, Array.isArray(candidate[name]) ? candidate[name].length : 0]));
    return { valid: true, data: candidate, counts, wrapped };
  }

  function monthEndKey(monthKey) {
    const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
    if (!match) throw new Error('El mes debe tener el formato AAAA-MM.');
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) throw new Error('El mes no es válido.');
    return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  }

  function stableStringify(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableStringify(value[key])).join(',') + '}';
  }

  function fingerprint(value) {
    if (value?.attachment?.path && value.attachment.content) {
      const attachment = { ...value.attachment };
      delete attachment.content;
      value = { ...value, attachment };
    }
    const input = stableStringify(value);
    let first = 0x811c9dc5;
    let second = 0x9e3779b9;
    for (let index = 0; index < input.length; index++) {
      const code = input.charCodeAt(index);
      first = Math.imul(first ^ code, 0x01000193);
      second = Math.imul(second ^ code, 0x85ebca6b);
    }
    return (first >>> 0).toString(16).padStart(8, '0') + (second >>> 0).toString(16).padStart(8, '0');
  }

  function makeSyncSnapshot(data) {
    const snapshot = {};
    COLLECTIONS.forEach(collection => {
      snapshot[collection] = {};
      (data && Array.isArray(data[collection]) ? data[collection] : []).forEach(item => {
        if (item && item.id != null) snapshot[collection][String(item.id)] = fingerprint(item);
      });
    });
    return { version: 1, records: snapshot };
  }

  function findSyncConflicts(snapshot, local, remote) {
    if (!snapshot || snapshot.version !== 1 || !snapshot.records) return [];
    const conflicts = [];
    COLLECTIONS.forEach(collection => {
      const base = snapshot.records[collection] || {};
      const localRows = new Map((local[collection] || []).filter(Boolean).map(item => [String(item.id), item]));
      const remoteRows = new Map((remote[collection] || []).filter(Boolean).map(item => [String(item.id), item]));
      const ids = new Set(Object.keys(base).concat(Array.from(localRows.keys()), Array.from(remoteRows.keys())));
      ids.forEach(id => {
        const localRow = localRows.has(id) ? localRows.get(id) : null;
        const remoteRow = remoteRows.has(id) ? remoteRows.get(id) : null;
        const localHash = localRow ? fingerprint(localRow) : null;
        const remoteHash = remoteRow ? fingerprint(remoteRow) : null;
        const localChanged = localHash !== (base[id] || null);
        const remoteChanged = remoteHash !== (base[id] || null);
        if (localChanged && remoteChanged && localHash !== remoteHash) {
          conflicts.push({ collection, recordId: id, localVersion: localRow, remoteVersion: remoteRow, localHash, remoteHash });
        }
      });
    });
    return conflicts;
  }

  function findUnbasedConflicts(local, remote) {
    const conflicts = [];
    COLLECTIONS.forEach(collection => {
      const localRows = new Map((local && local[collection] || []).filter(Boolean).map(item => [String(item.id), item]));
      const remoteRows = new Map((remote && remote[collection] || []).filter(Boolean).map(item => [String(item.id), item]));
      localRows.forEach((localVersion, id) => {
        const remoteVersion = remoteRows.get(id);
        if (!remoteVersion) return;
        const localHash = fingerprint(localVersion);
        const remoteHash = fingerprint(remoteVersion);
        if (localHash !== remoteHash) conflicts.push({ collection, recordId: id, localVersion, remoteVersion, localHash, remoteHash });
      });
    });
    return conflicts;
  }

  function numeric(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function financialMetrics(invoices, payments, expenses, monthKey) {
    const invoiceRows = Array.isArray(invoices) ? invoices.filter(row => row.status !== 'Borrador') : [];
    const paymentRows = Array.isArray(payments) ? payments : [];
    const expenseRows = Array.isArray(expenses) ? expenses : [];
    const round = value => Math.round((value + Number.EPSILON) * 100) / 100;
    const summarizeInvoices = rows => rows.reduce((result, row) => {
      const base = Math.max(0, numeric(row.amount));
      const tax = Math.round((base * Math.max(0, numeric(row.taxRate)) / 100 + Number.EPSILON) * 100) / 100;
      result.base += base;
      result.tax += tax;
      result.total += base + tax;
      return result;
    }, { base: 0, tax: 0, total: 0 });
    const monthInvoices = invoiceRows.filter(row => String(row.date || '').slice(0, 7) === monthKey);
    const monthExpenses = expenseRows.filter(row => String(row.date || '').slice(0, 7) === monthKey);
    const all = summarizeInvoices(invoiceRows);
    const month = summarizeInvoices(monthInvoices);
    const costTotal = rows => round(rows.reduce((sum, row) => sum + Math.max(0, numeric(row.amount)), 0));
    return {
      baseInvoiced: round(all.base), taxCharged: round(all.tax), totalInvoiced: round(all.total),
      collected: round(paymentRows.reduce((sum, row) => sum + numeric(row.amount), 0)),
      recordedCosts: costTotal(expenseRows),
      monthBaseInvoiced: round(month.base), monthTaxCharged: round(month.tax), monthTotalInvoiced: round(month.total),
      monthRecordedCosts: costTotal(monthExpenses)
    };
  }

  function normalizeSupplierCost(price, options) {
    const opts = options || {};
    const isNet = !!(opts.explicitNet || opts.rowSaysNet);
    const rowRate = Number(opts.rowTaxRate);
    const fallbackRate = Math.max(0, numeric(opts.fallbackTaxRate));
    const taxRate = isNet ? 0 : Number.isFinite(rowRate) && rowRate >= 0 && rowRate <= 100 ? rowRate : fallbackRate;
    const includesTax = !isNet && !!(opts.explicitGross || opts.rowSaysTaxIncluded || opts.includesTax === true || opts.includesTax === 'gross');
    const amount = Math.max(0, numeric(price));
    const net = includesTax && taxRate > 0 ? amount / (1 + taxRate / 100) : amount;
    return { unitCost: Math.round((net + Number.EPSILON) * 100) / 100, taxRateApplied: includesTax ? taxRate : 0, includesTax };
  }

  function customerMaterialDescription(value) {
    const source = /\b(?:obramat|coelca|preoc|cype|ciec canarias|el almac[eé]n fotovoltaico)\b/i;
    return String(value || '').split(/\s*[·|]\s*|\r?\n/)
      .map(part => part
        .replace(/(?:https?:\/\/|www\.)\S+/gi, '')
        .replace(/(?:^|\s|[,(])(?:proveedor|procedencia|origen del material|referencia de compra|ref\. del proveedor)\s*[:=].*$/i, '')
        .replace(/\s*[([]?\b(?:obramat|coelca|preoc|cype|ciec canarias|el almac[eé]n fotovoltaico)\b\s*[)\]]?\s*$/i, '')
        .trim())
      .filter(part => part && !source.test(part))
      .join(' · ');
  }

  function reminderItems(data, outstanding) {
    const items = [];
    function add(type, record, date, label, time = '') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return;
      items.push({ type, id: record.id, date, time, label,
        title: record.title || record.name || record.company || record.number || label });
    }
    for (const event of data.events) {
      if (['Realizada', 'Cancelada'].includes(event.status)) continue;
      add('event', event, event.date, event.kind || 'Cita', event.time);
    }
    for (const work of data.works) {
      if (['Terminada', 'Entregada', 'Cancelada'].includes(work.status)) continue;
      if (['Pendiente', 'Planificada'].includes(work.status)) add('work', work, work.start, 'Inicio de instalación');
      add('work', work, work.end, 'Entrega de obra');
    }
    for (const quote of data.quotes) {
      if (quote.status === 'Borrador') add('quote', quote, quote.sendBy || quote.date || String(quote.createdAt || '').slice(0, 10), 'Enviar presupuesto');
      if (quote.status === 'Enviada') add('quote', quote, quote.validUntil, 'Vence el presupuesto');
    }
    for (const task of data.tasks) {
      if (!['Hecha', 'Cancelada'].includes(task.status)) add('task', task, task.due, task.category === 'Incidencia' ? 'Incidencia' : 'Tarea');
    }
    for (const lead of data.leads) {
      if (!['Ganado', 'Perdido'].includes(lead.stage)) add('lead', lead, lead.nextDate, 'Seguimiento');
    }
    for (const invoice of data.invoices) {
      if (!['Borrador', 'Pagada'].includes(invoice.status) && outstanding(invoice) > 0) add('invoice', invoice, invoice.due, 'Cobro pendiente');
    }
    return items.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }

  function remindersForDay(items, day) {
    return items.filter(item => item.date === day || (item.type !== 'event' && item.date < day));
  }

  function reminderPlan(items, now, dailyTime, days = 35) {
    const plan = [];
    const keyDate = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')].join('-');
    const horizon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
    for (let offset = 0; offset < days; offset++) {
      const day = keyDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));
      const due = remindersForDay(items, day);
      if (!due.length) continue;
      const at = +new Date(day + 'T' + dailyTime);
      const counts = new Map();
      for (const item of due) counts.set(item.label, (counts.get(item.label) || 0) + 1);
      const body = [...counts].map(([label, count]) => label + ': ' + count).join(' · ');
      const endOfDay = +new Date(day + 'T23:59:59');
      plan.push({ key: 'day:' + day, at, until: endOfDay, title: 'Mi día · ' + due.length + ' pendientes', body });
    }
    for (const item of items) {
      if (item.type === 'work' && item.label === 'Inicio de instalación') {
        const start = new Date(item.date + 'T09:00');
        if (start > now && start < horizon) {
          const eve = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1, 18);
          plan.push({ key: 'work:' + item.id + ':' + item.date, at: +eve, until: +new Date(item.date + 'T00:00'),
            title: 'Instalación mañana', body: item.title });
        }
      }
      if (item.type !== 'event' || !/^\d{2}:\d{2}$/.test(item.time || '')) continue;
      const start = +new Date(item.date + 'T' + item.time);
      if (!(start > +now && start < +horizon)) continue;
      plan.push({ key: 'event:' + item.id + ':' + start, at: start - 60 * 60 * 1000, until: start,
        title: item.label + ' · ' + item.time, body: item.title });
    }
    return plan.sort((a, b) => a.at - b.at).slice(0, 512);
  }

  return { COLLECTIONS, migrateInboxEntries, onboardingChecklist, inspectBackup, monthEndKey, stableStringify, fingerprint, makeSyncSnapshot, findSyncConflicts, findUnbasedConflicts, financialMetrics, normalizeSupplierCost, customerMaterialDescription, reminderItems, remindersForDay, reminderPlan };
});
