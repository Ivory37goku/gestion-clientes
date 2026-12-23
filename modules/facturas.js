(window.GestionClientesModules ||= Object.create(null))["facturas"] = function (app) {
  'use strict';

  function taxAmount(row) { return app.roundMoney(Math.max(0, app.num(row.amount)) * Math.max(0, app.num(row.taxRate)) / 100); }
  function total(row) { return app.roundMoney(Math.max(0, app.num(row.amount)) + taxAmount(row)); }
  function paidFor(invoice) { return app.data.payments.filter(p => p.invoiceId === invoice.id).reduce((s, p) => s + app.num(p.amount), 0); }
  function outstanding(invoice) { return invoice.status === 'Borrador' ? 0 : Math.max(0, total(invoice) - paidFor(invoice)); }

  function renderFinance() {
    const invoices = app.data.invoices.slice().sort((a, b) => String(b.date || '').localeCompare(a.date || ''));
    const expenses = app.data.expenses.slice().sort((a, b) => String(b.date || '').localeCompare(a.date || ''));
    const due = invoices.reduce((s, x) => s + outstanding(x), 0);
    const paid = app.data.payments.reduce((s, x) => s + app.num(x.amount), 0);
    const month = app.today.slice(0, 7);
    const monthExpenses = expenses.filter(x => (x.date || '').slice(0, 7) === month).reduce((s, x) => s + app.num(x.amount), 0);
    const invRows = invoices.length ? '<div class="list">' + invoices.map(i => {
      const balance = outstanding(i);
      const status = i.status === 'Borrador' ? 'Borrador' : balance <= 0 ? 'Pagada' : paidFor(i) > 0 ? 'Parcial' : (i.due && i.due < app.today ? 'Vencida' : i.status);
      const actions = (balance > 0 ? '<button class="tiny-btn" data-action="payment" data-id="' + app.esc(i.id) + '" title="Registrar cobro">＋ cobro</button>' : '') + '<button class="tiny-btn" data-action="edit" data-type="invoice" data-id="' + app.esc(i.id) + '">Editar</button>';
      return '<div class="row-item"><div class="row-main" data-action="detail" data-type="invoice" data-id="' + app.esc(i.id) + '"><div class="row-title">' + app.esc(i.number || i.title || 'Factura') + app.badge(status) + '</div><div class="row-sub">' + app.esc(app.selected(app.data.clients, i.clientId) + (i.workId ? ' · ' + app.workName(i.workId) : '') + ' · vence ' + app.dateFmt(i.due)) + '</div></div><div class="row-end"><div><div class="row-amount">' + app.esc(app.money(total(i))) + '</div><div class="row-date">Pendiente ' + app.esc(app.money(balance)) + '</div></div><div class="row-actions">' + actions + '</div></div></div>';
    }).join('') + '</div>' : app.empty('Aún no hay facturas', 'Crea una factura para controlar vencimientos y pagos.', 'invoice', 'Nueva factura');
    const expRows = expenses.length ? '<div class="list">' + expenses.map(x => app.row(x.title, (x.category || 'Gasto') + ' · ' + app.dateFmt(x.date) + (x.workId ? ' · ' + app.workName(x.workId) : ''), x.paid ? 'Pagado' : 'Pendiente', app.amountEnd(x.amount, x.vendor || ''), '', x.id, 'expense')).join('') + '</div>' : app.empty('Sin gastos registrados', 'Registra costes para conocer el margen real de cada obra.', 'expense', 'Añadir gasto');
    const paymentRows = app.data.payments.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 8);
    const paymentContent = paymentRows.length ? '<div class="list">' + paymentRows.map(p => app.row(app.selected(app.data.invoices, p.invoiceId, 'Cobro') + (p.method ? ' · ' + p.method : ''), app.selected(app.data.clients, (app.data.invoices.find(i => i.id === p.invoiceId) || {}).clientId) + ' · ' + app.dateFmt(p.date), 'Cobrado', '<span class="row-amount">' + app.esc(app.money(p.amount)) + '</span>', '', p.id, 'payment')).join('') + '</div>' : app.empty('No hay cobros registrados', 'Al registrar un cobro en una factura aparecerá aquí.');
    return app.header('CONTROL FINANCIERO', 'Facturas y gastos', 'Sigue lo emitido, lo cobrado y los costes de cada obra.', app.newBtn('invoice', 'Nueva factura') + app.newBtn('expense', 'Añadir gasto')) +
      '<div class="kpis">' + app.kpi('Pendiente de cobro', app.money(due), app.plural(invoices.filter(i => outstanding(i) > 0).length, 'factura abierta', 'facturas abiertas'), '€') + app.kpi('Cobrado registrado', app.money(paid), app.plural(app.data.payments.length, 'movimiento de cobro', 'movimientos de cobro'), '✓') + app.kpi('Gastos este mes', app.money(monthExpenses), app.monthFmt(month), '↘') + app.kpi('Obras con costes', new Set(expenses.filter(x => x.workId).map(x => x.workId)).size, 'con gastos asociados', '▦') + '</div>' +
      '<div class="grid-2"><div>' + app.card('Facturas', invRows, 'Importes, vencimientos y cobros parciales') + '<div style="margin-top:14px">' + app.card('Cobros recientes', paymentContent, 'Últimos pagos recibidos') + '</div></div>' + app.card('Gastos', expRows, 'Vincula los costes a cada obra') + '</div>';
  }

  function renderReports() {
    const month = app.today.slice(0, 7);
    const open = app.data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage));
    const win = app.data.leads.filter(l => l.stage === 'Ganado');
    const financial = app.CORE.financialMetrics(app.data.invoices, app.data.payments, app.data.expenses, month);
    const monthDifference = financial.monthBaseInvoiced - financial.monthRecordedCosts;
    const workRows = app.data.works.length ? '<div class="table-wrap"><table><thead><tr><th>Obra</th><th>Cliente</th><th>Estado</th><th class="numeric">Presupuesto</th><th class="numeric">Avance</th><th class="numeric">Gastos</th></tr></thead><tbody>' + app.data.works.map(w => '<tr><td><strong>' + app.esc(w.name) + '</strong></td><td>' + app.esc(app.selected(app.data.clients, w.clientId)) + '</td><td>' + app.badge(w.status) + '</td><td class="numeric">' + app.esc(app.money(w.budget)) + '</td><td class="numeric">' + app.esc(app.num(w.progress) + '%') + '</td><td class="numeric">' + app.esc(app.money(app.data.expenses.filter(e => e.workId === w.id).reduce((s, e) => s + app.num(e.amount), 0))) + '</td></tr>').join('') + '</tbody></table></div>' : app.empty('Sin obras para analizar', 'Crea obras para consultar su presupuesto y costes.', 'work', 'Crear obra');
    return app.header('ANÁLISIS', 'Informes', 'Una lectura rápida del estado comercial y financiero.', '<button class="btn" data-action="print">Imprimir / PDF</button><button class="btn" data-action="export-report">Exportar CSV</button>') +
      '<div class="kpis">' + app.kpi('Leads activos', open.length, app.money(open.reduce((s, x) => s + app.num(x.value), 0)) + ' de valor potencial', '✳') + app.kpi('Conversión ganada', win.length + (app.data.leads.length ? ' / ' + app.data.leads.length : ''), app.data.leads.length ? Math.round(win.length / app.data.leads.length * 100) + '% del total' : 'Sin leads todavía', '↗') + app.kpi('Facturado acumulado', app.money(financial.totalInvoiced), 'Base ' + app.money(financial.baseInvoiced) + ' · IGIC ' + app.money(financial.taxCharged), '€') + app.kpi('Gastos registrados', app.money(financial.recordedCosts), 'Importe anotado; IGIC sin separar', '↘') + '</div>' +
      '<div class="grid-2 grid-even">' + app.card('Actividad financiera · ' + app.monthFmt(month), '<div class="list">' + app.row('Base facturada', 'Antes de IGIC', '', '<span class="row-amount">' + app.esc(app.money(financial.monthBaseInvoiced)) + '</span>') + app.row('IGIC en facturas', 'Calculado con el tipo de cada factura', '', '<span class="row-amount">' + app.esc(app.money(financial.monthTaxCharged)) + '</span>') + app.row('Total facturado', 'Base más IGIC', '', '<span class="row-amount">' + app.esc(app.money(financial.monthTotalInvoiced)) + '</span>') + app.row('Gastos anotados', 'Tal como se introdujeron', '', '<span class="row-amount">' + app.esc(app.money(financial.monthRecordedCosts)) + '</span>') + app.row('Diferencia orientativa', 'Base facturada menos gastos anotados', '', '<span class="row-amount">' + app.esc(app.money(monthDifference)) + '</span>') + '</div><p class="modal-note">La diferencia es solo orientativa, no un beneficio contable o fiscal. Los gastos no separan automáticamente su IGIC y pueden haberse anotado con o sin impuesto.</p>', 'Ventas, impuesto y gastos se muestran por separado') + app.card('Datos de la empresa', '<div class="list">' + app.row('Clientes', String(app.data.clients.length), '', '') + app.row('Obras activas', String(app.data.works.filter(w => w.status === 'En curso').length), '', '') + app.row('Tareas pendientes', String(app.data.tasks.filter(t => app.isTaskOpen(t)).length), '', '') + app.row('Presupuestos enviados', String(app.data.quotes.filter(q => q.status === 'Enviada').length), '', '') + '</div>', 'Actividad registrada') + '</div><div style="margin-top:14px">' + app.card('Rentabilidad por obra', workRows, 'Presupuesto frente a gastos asociados') + '</div>';
  }

  function quoteToInvoice(id) {
    const q = app.data.quotes.find(x => x.id === id);
    if (!q) return;
    const existingInvoice = app.data.invoices.find(invoice => invoice.sourceQuoteId === q.id);
    if (existingInvoice) {
      app.renderDetail('invoice', existingInvoice.id);
      app.toast('Este presupuesto ya tiene una factura vinculada. He abierto la existente.', 'good');
      return;
    }
    const previousQuote = app.clone(q);
    const time = app.nowIso();
    const invoice = { id: app.uid(), title: q.title, number: '', clientId: q.clientId, workId: q.workId, date: app.today, due: '', amount: app.num(q.amount), items: Array.isArray(q.items) ? app.clone(q.items) : [], taxName: q.taxName || app.data.company.taxName || 'IGIC', taxRate: app.num(q.taxRate), status: 'Borrador', notes: '', createdAt: time, updatedAt: time, sourceQuoteId: q.id };
    if (!app.commitChange(() => {
      app.data.invoices.unshift(invoice);
      const currentQuote = app.data.quotes.find(x => x.id === id);
      currentQuote.status = 'Aceptada';
      currentQuote.updatedAt = time;
      app.syncQuoteRelatedData(currentQuote, previousQuote, time);
    })) return;
    app.$('#modal-root').innerHTML = '';
    app.setView('finance');
    app.toast('Presupuesto convertido en factura borrador.', 'good');
  }

  function openPayment(invoiceId) {
    const invoice = app.data.invoices.find(x => x.id === invoiceId);
    if (!invoice) return;
    if (invoice.status === 'Borrador') return app.toast('Emite la factura antes de registrar un cobro.', 'bad');
    if (outstanding(invoice) <= 0) return app.toast('Esta factura ya está completamente cobrada.', 'good');
    app.openForm('payment', '', { invoiceId, amount: outstanding(invoice), date: app.today });
  }

  function handleFacturasAction(action, target) {
    if (action === 'quote-to-invoice') { quoteToInvoice(target.dataset.id); return true; }
    if (action === 'payment') { openPayment(target.dataset.id); return true; }
    return false;
  }

  return {
    handleFacturasAction,
    outstanding,
    paidFor,
    renderFinance,
    renderReports,
    taxAmount,
    total
  };
};
