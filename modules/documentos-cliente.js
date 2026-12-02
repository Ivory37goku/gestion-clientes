(window.GestionClientesModules ||= Object.create(null))["documentos-cliente"] = function (app) {
  'use strict';

  function documentBrandMarkup(type, item) {
    const brand = app.normalizeBranding(app.data.company.branding);
    const image = brand.logoData || app.brandIconDataUrl(brand);
    const title = type === 'invoice' ? 'Factura' : 'Presupuesto';
    const details = [app.data.company.taxId, app.data.company.phone, app.data.company.email, app.data.company.address].filter(Boolean).join(' · ');
    return '<header class="document-brandline" style="--document-brand:' + brand.primaryColor + ';--document-brand-secondary:' + brand.secondaryColor + '"><div class="document-brand-lockup"><span class="document-brand-mark" data-logo-background="' + app.esc(brand.logoBackground) + '"><img src="' + image + '" alt=""></span><span><strong>' + app.esc(app.data.company.name || brand.appName) + '</strong><small>' + app.esc(brand.tagline || brand.appName) + '</small></span></div><div class="document-company-contact">' + app.esc(details) + '</div><div class="document-number"><small>' + title + '</small><strong>' + app.esc(item.number || item.title || '') + '</strong></div></header>';
  }

  function openCustomerDocument(type, id) {
    const invoice = type === 'invoice';
    const item = (invoice ? app.data.invoices : app.data.quotes).find(row => row.id === id);
    if (!item || (!invoice && !app.confirmQuoteReview(item))) return;
    const label = invoice ? (item.status === 'Borrador' ? 'Factura · Borrador' : 'Factura') : 'Presupuesto';
    const client = app.data.clients.find(row => row.id === item.clientId) || {};
    const brand = app.normalizeBranding(app.data.company.branding);
    const sourceQuote = invoice && app.data.quotes.find(row => row.id === item.sourceQuoteId);
    const copiedQuoteNotes = sourceQuote && (sourceQuote.notes === item.notes ||
      (sourceQuote.revisions || []).some(revision => revision.snapshot?.notes === item.notes));
    const notes = invoice ? (copiedQuoteNotes ? '' : item.notes) : item.clientTerms;
    const fields = [
      ['Emisor', app.data.company.name || brand.appName],
      ['NIF / CIF del emisor', app.data.company.taxId],
      ['Dirección del emisor', app.data.company.address],
      ['Contacto', [app.data.company.phone, app.data.company.email].filter(Boolean).join(' · ')],
      ['Cliente', [client.company, client.name].filter(Boolean).filter((value, i, all) => all.indexOf(value) === i).join(' · ')],
      ['NIF / CIF del cliente', client.taxId],
      ['Dirección del cliente', client.address],
      ['Fecha de emisión', app.dateFmt(item.date)],
      [invoice ? 'Vencimiento' : 'Válido hasta', (invoice ? item.due : item.validUntil) ? app.dateFmt(invoice ? item.due : item.validUntil) : '']
    ].filter(([, value]) => value);
    const lines = (Array.isArray(item.items) ? item.items : []).map(line => [
      app.CORE.customerMaterialDescription(line.customerDescription || line.description) || line.category || 'Partida',
      app.num(line.quantity).toLocaleString('es-ES') + ' ' + (line.unit || 'ud'),
      app.money(line.unitPrice), app.money(app.quoteLineTotal(line)), line.category || 'Otros'
    ]);
    const totals = [
      ['Base imponible', app.money(item.amount)],
      [(item.taxName || 'IGIC') + ' (' + app.num(item.taxRate) + ' %)', app.money(app.taxAmount(item))],
      ['Total', app.money(app.total(item))]
    ];
    const study = !invoice && app.data.works.find(work => work.id === item.workId)?.solarStudy;
    const result = study?.result;
    const solar = result ? [
      ['Producción anual estimada', app.solarNumber(result.annualKwh) + ' kWh'],
      ['Rendimiento', app.solarNumber(result.specificYield) + ' kWh/kWp'],
      ['Potencia', app.solarNumber(study.config?.peakPower || result.config?.peakPower) + ' kWp'],
      ['Radiación anual', app.solarNumber(result.annualIrradiation) + ' kWh/m²'],
      ...(result.monthly || []).map(row => [app.monthName(row.month), app.solarNumber(row.energyKwh) + ' kWh']),
      ['Fuente', 'PVGIS 5.3 (Comisión Europea, JRC). La producción real depende de la instalación y las sombras.']
    ] : [];
    const title = [label, item.number].filter(Boolean).join(' ');
    const model = { title, subject: item.title, logo: brand.logoData, fields, lines, totals, solar, notes, notesLabel: invoice ? 'Detalle' : 'Condiciones' };
    const fieldMarkup = rows => rows.map(([key, value]) => '<div><dt>' + app.esc(key) + '</dt><dd>' + app.esc(value) + '</dd></div>').join('');
    const lineMarkup = lines.length ? '<h3>Desglose de partidas</h3><table class="customer-document-lines"><thead><tr><th>Concepto</th><th>Cantidad</th><th>Precio unit.</th><th>Importe</th></tr></thead><tbody>' + lines.map(([description, quantity, unitPrice, amount, category]) =>
      '<tr><td><small>' + app.esc(category) + '</small><strong>' + app.esc(description) + '</strong></td><td>' + app.esc(quantity) + '</td><td>' + app.esc(unitPrice) + '</td><td>' + app.esc(amount) + '</td></tr>').join('') + '</tbody></table>' : '';
    app.$('#modal-root').innerHTML = '<div class="modal-backdrop" data-action="backdrop"><section class="modal customer-document-modal" role="dialog" aria-modal="true" aria-labelledby="customer-document-title"><div class="modal-head"><h2 id="customer-document-title">Vista de cliente</h2><button class="close-btn" type="button" data-action="close-modal" aria-label="Cerrar">×</button></div><div class="modal-body"><article class="customer-document">' +
      '<header class="customer-document-header"><div>' + (model.logo ? '<img alt="" src="' + app.esc(model.logo) + '">' : '') + '<h3>' + app.esc(title) + '</h3><p>' + app.esc(model.subject) + '</p></div><div class="customer-document-total"><span>Total con impuestos</span><strong>' + app.esc(totals.at(-1)[1]) + '</strong></div></header>' +
      '<div class="customer-document-details"><section><h3>Emisor</h3><dl>' + fieldMarkup(fields.filter(([key]) => ['Emisor', 'NIF / CIF del emisor', 'Dirección del emisor', 'Contacto'].includes(key))) + '</dl></section>' +
      '<section><h3>Cliente y fechas</h3><dl>' + fieldMarkup(fields.filter(([key]) => !['Emisor', 'NIF / CIF del emisor', 'Dirección del emisor', 'Contacto'].includes(key))) + '</dl></section></div>' +
      lineMarkup + '<section class="customer-document-summary"><h3>Resumen de importes</h3><dl class="customer-document-totals">' + fieldMarkup(totals) + '</dl></section>' + (notes ? '<h3>' + model.notesLabel + '</h3><p>' + app.esc(notes) + '</p>' : '') +
      (solar.length ? '<h3>Estimación solar</h3><dl>' + fieldMarkup(solar) + '</dl>' : '') +
      '</article><p class="modal-note" role="status"></p></div><div class="modal-foot"><div><button type="button" class="btn btn-sm" data-action="detail" data-type="' + type + '" data-id="' + app.esc(id) + '">Volver a la ficha</button>' +
      (invoice ? '' : '<button type="button" class="btn btn-sm" data-action="share-quote" data-id="' + app.esc(id) + '">Enlace seguro</button>') +
      '</div><div><button type="button" class="btn btn-sm" data-document-pdf="download">Descargar PDF</button><button type="button" class="btn btn-primary btn-sm" data-document-pdf="share">Compartir PDF</button></div></div></section></div>';
    const modal = app.$('.customer-document-modal');
    const status = app.$('[role="status"]', modal);
    const fileName = (label.toLowerCase() + '-' + (item.number || item.title || 'cliente')).replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 100) + '.pdf';
    const buttons = app.$$('[data-document-pdf]', modal);
    let pdf;
    buttons.forEach(button => button.addEventListener('click', async () => {
      buttons.forEach(control => { control.disabled = true; });
      status.textContent = 'Preparando PDF…';
      try {
        pdf ||= await window.GestionDelivery.generateCustomerPdf(model);
        if (!modal.isConnected) return;
        const share = button.dataset.documentPdf === 'share';
        if (share && window.AndroidBridge?.sharePdf?.(app.toBase64Utf8(pdf), fileName)) {
          status.textContent = 'PDF listo para compartir.';
          return;
        }
        if (share && typeof navigator.share === 'function') {
          const files = [new File([pdf], fileName, { type: 'application/pdf' })];
          if (navigator.canShare?.({ files })) {
            try {
              await navigator.share({ files });
              status.textContent = 'PDF entregado al menú de compartir.';
              return;
            } catch (error) {
              if (error.name === 'AbortError') { status.textContent = 'Puedes volver a compartir el PDF.'; return; }
            }
          }
        }
        const saved = await app.download(fileName, pdf, 'application/pdf');
        status.textContent = saved ? 'PDF guardado. Puedes adjuntarlo en WhatsApp o correo.' : 'El PDF no se guardó. Puedes intentarlo de nuevo.';
      } catch (error) {
        console.error('PDF de cliente:', error);
        status.textContent = 'No se pudo preparar el PDF. Vuelve a intentarlo.';
      } finally {
        buttons.forEach(control => { control.disabled = false; });
      }
    }));
  }

  function printPage() {
    if (window.AndroidBridge && typeof window.AndroidBridge.printReport === 'function') window.AndroidBridge.printReport();
    else window.print();
  }

  function handleDocumentosClienteAction(action, target) {
    if (action === 'preview-customer-document') { openCustomerDocument(target.dataset.type, target.dataset.id); return true; }
    if (action === 'print') { printPage(); return true; }
    return false;
  }

  return {
    handleDocumentosClienteAction,
    documentBrandMarkup,
    printPage
  };
};
