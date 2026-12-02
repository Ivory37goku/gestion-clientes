(window.GestionClientesModules ||= Object.create(null))["entregas"] = function (app) {
  'use strict';

  function deliveryPanel(type, record) {
    if (type !== 'work' && type !== 'client') return '';
    const works = type === 'work' ? [record] : app.data.works.filter(work => work.delivery?.act?.client.id === record.id);
    if (!works.length) return '';
    const buttons = works.map(work => {
      const act = work.delivery?.act;
      const label = act ? (type === 'work' ? 'Abrir acta firmada' : work.name + ' · ' + window.GestionDelivery.date(act.signedAt)) : work.delivery ? 'Continuar borrador' : 'Preparar entrega';
      return '<button type="button" class="btn btn-sm" data-action="work-delivery" data-id="' + app.esc(work.id) + '">' + app.esc(label) + '</button>';
    }).join('');
    return '<section class="context-panel"><div class="context-panel-head"><div><h3>Entrega y conformidad</h3></div></div><div class="location-actions">' + buttons + '</div></section>';
  }

  function deliveryPreview(draft, signed) {
    const delivery = window.GestionDelivery;
    const details = delivery.details(draft).map(([label, value]) => '<div><dt>' + app.esc(label) + '</dt><dd>' + app.esc(value) + '</dd></div>').join('');
    const gallery = draft.photos.map(photo => '<figure><img src="' + app.esc(delivery.imageUrl(photo.image, 'jpeg')) + '" alt="' + app.esc(delivery.photoLabel(photo.kind)) + '"><figcaption>' + app.esc(delivery.photoLabel(photo.kind)) + '</figcaption></figure>').join('');
    const signatures = signed ? '<div class="delivery-signatures">' + [draft.customerSignature, draft.technicianSignature].map((signer, index) => '<figure><img src="' + app.esc(delivery.imageUrl(signer.image, 'png')) + '" alt="Firma de ' + app.esc(signer.name) + '"><figcaption>' + (index ? 'Técnico' : 'Cliente') + ' · ' + app.esc(signer.name) + '</figcaption></figure>').join('') + '</div>' : '';
    return '<article class="delivery-act"><dl>' + details + '</dl><h3>Equipos instalados</h3><p>' + app.esc(draft.equipment) +
      '</p><h3>Comprobaciones</h3><ul>' + delivery.checks.filter(([id]) => draft.checks[id]).map(([, label]) => '<li>' + app.esc(label) + '</li>').join('') +
      '</ul><h3>Observaciones</h3><p>' + app.esc(draft.notes || 'Sin observaciones') + '</p><h3>Conformidad</h3><p>' + app.esc(draft.consent) +
      '</p>' + signatures + '<h3>Fotografías</h3><div class="delivery-gallery">' + gallery + '</div></article>';
  }

  function openWorkDelivery(id) {
    const work = app.data.works.find(record => record.id === id);
    const client = work && app.data.clients.find(record => record.id === work.clientId);
    if (!work) return;
    const delivery = window.GestionDelivery;
    const modalRoot = app.$('#modal-root');
    const button = (action, label, primary = false) => '<button type="button" class="btn' + (primary ? ' btn-primary' : '') + '" data-delivery="' + action + '">' + label + '</button>';
    const frame = (body, footer) => {
      modalRoot.innerHTML = '<div class="modal-backdrop"><section class="modal delivery-modal" role="dialog" aria-modal="true" aria-labelledby="delivery-title"><div class="modal-head"><h2 id="delivery-title">Entrega y conformidad</h2><button type="button" class="close-btn" data-delivery="back" aria-label="Volver a la obra">×</button></div><div class="modal-body">' + body +
        '</div><div class="modal-foot"><div>' + button('back', 'Volver a la obra') + '</div><div>' + footer + '</div></div></section></div>';
      return app.$('.delivery-modal', modalRoot);
    };
    const savedAct = work.delivery?.act;
    if (savedAct) {
      const modal = frame(deliveryPreview(savedAct, true), button('print', 'Imprimir') + button('share', 'Compartir PDF') + button('pdf', 'Descargar PDF', true));
      modal.onclick = async event => {
        const target = event.target.closest('[data-delivery]');
        if (!target || target.disabled) return;
        const action = target.dataset.delivery;
        if (action === 'back') { app.renderDetail('work', id); return; }
        if (action === 'print') { app.printPage(); return; }
        const name = 'acta-entrega-' + String(savedAct.work.name || 'obra').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 70) + '.pdf';
        target.disabled = true;
        try {
          const bytes = await delivery.generatePdf(savedAct);
          if (action === 'share') {
            if (window.AndroidBridge?.sharePdf?.(app.toBase64Utf8(bytes), name)) return;
            const file = new File([bytes], name, { type: 'application/pdf' });
            if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
          }
          const saved = await app.download(name, bytes, 'application/pdf');
          if (saved && action === 'share') app.toast('PDF guardado. Puedes adjuntarlo en WhatsApp o en tu correo.', 'good');
          else if (!saved) app.toast('El PDF no se guardó.', 'bad');
        } catch (error) {
          if (error.name !== 'AbortError') app.toast('No se pudo preparar el PDF.', 'bad');
        } finally { target.disabled = false; }
      };
      return;
    }
    if (!client) { app.toast('Vincula un cliente a la obra antes de preparar la entrega.', 'bad'); return; }
    const previous = work.delivery;
    const draft = app.clone(previous?.draft || { photos: [], checks: {}, equipment: '', notes: '' });
    function editor() {
      const photoRows = delivery.photos.map(([key, label]) => '<section class="delivery-photo-row"><div><strong>' + app.esc(label) + '</strong> <small>' + (key === 'extra' ? 'Opcional' : 'Obligatoria') +
        '</small></div><div class="location-actions"><label class="btn btn-sm">Subir fotos<input type="file" accept="image/*" multiple data-photo-kind="' + key +
        '"></label><label class="btn btn-sm">Hacer foto<input type="file" accept="image/*" capture="environment" data-photo-kind="' + key +
        '"></label></div><div class="delivery-thumbnails">' + draft.photos.map((photo, index) => photo.kind === key ? '<figure><img alt="' + app.esc(label) +
        '" src="' + app.esc(delivery.imageUrl(photo.image, 'jpeg')) + '"><button type="button" class="tiny-btn" data-delivery="remove" data-index="' + index + '">Quitar</button></figure>' : '').join('') + '</div></section>').join('');
      const checkboxes = delivery.checks.map(([key, label]) => '<label><input type="checkbox" data-check="' + key + '"' + (draft.checks[key] ? ' checked' : '') + '> ' + app.esc(label) + '</label>').join('');
      const modal = frame('<p>Adjunta fotos nítidas de la instalación y de las etiquetas con números de serie.</p>' + photoRows +
        '<fieldset class="delivery-checks"><legend>Lista de comprobación</legend>' + checkboxes + '</fieldset><div class="fields"><label class="field full">Equipos instalados<textarea data-draft="equipment" rows="3" maxlength="2000" placeholder="Modelo, cantidad y números de serie">' + app.esc(draft.equipment) +
        '</textarea></label><label class="field full">Observaciones<textarea data-draft="notes" rows="3" maxlength="2000">' + app.esc(draft.notes) +
        '</textarea></label></div><div role="status" class="delivery-feedback"></div>', button('save', 'Guardar borrador') + button('review', 'Revisar y firmar', true));
      const feedback = app.$('.delivery-feedback', modal);
      let loading = false;
      function read() {
        draft.equipment = app.$('[data-draft="equipment"]', modal).value.trim();
        draft.notes = app.$('[data-draft="notes"]', modal).value.trim();
        app.$$('[data-check]', modal).forEach(input => { draft.checks[input.dataset.check] = input.checked; });
      }
      modal.onchange = async event => {
        const input = event.target;
        const kind = input.dataset.photoKind;
        if (!kind || !input.files.length || loading) return;
        read();
        const files = [...input.files];
        if (files.length + draft.photos.length > delivery.limit) {
          feedback.textContent = 'Puedes guardar hasta ' + delivery.limit + ' fotos por acta.';
          input.value = '';
          return;
        }
        loading = true;
        modal.setAttribute('aria-busy', 'true');
        feedback.textContent = 'Preparando fotos…';
        try {
          const images = [];
          for (const file of files) images.push({ kind, image: await delivery.compress(file) });
          if (!modal.isConnected) return;
          read();
          draft.photos.push(...images);
          editor();
        } catch (error) {
          feedback.textContent = error.message || 'No se pudo abrir la foto. Prueba con un archivo JPG o PNG.';
          input.value = '';
        } finally {
          loading = false;
          modal.removeAttribute('aria-busy');
        }
      };
      modal.onclick = event => {
        const target = event.target.closest('[data-delivery]');
        if (!target || loading) return;
        read();
        if (target.dataset.delivery === 'back') { app.renderDetail('work', id); return; }
        if (target.dataset.delivery === 'remove') { draft.photos.splice(Number(target.dataset.index), 1); editor(); return; }
        if (target.dataset.delivery === 'save') {
          if (saveDelivery({ draft: app.clone(draft) })) { app.renderDetail('work', id); app.toast('Borrador de entrega guardado.', 'good'); }
          return;
        }
        const missing = delivery.missing(draft);
        if (missing.length) { feedback.textContent = 'Completa lo que falta: ' + missing.join(' · '); return; }
        review();
      };
    }

    function saveDelivery(value) {
      const current = app.data.works.find(record => record.id === id);
      if (!current || current.delivery?.act || current.clientId !== client.id || JSON.stringify(current.delivery || null) !== JSON.stringify(previous || null)) {
        app.toast('La obra o el borrador ha cambiado. Abre de nuevo la ficha antes de continuar.', 'bad');
        return false;
      }
      return app.commitChange(() => {
        current.delivery = value;
        current.updatedAt = app.nowIso();
        if (value.act) { current.status = 'Entregada'; current.progress = 100; }
      });
    }

    function review() {
      const act = {
        ...app.clone(draft),
        company: app.data.company.name || 'Empresa instaladora',
        client: { id: client.id, name: [client.name, client.company].filter(Boolean).join(' · '), taxId: client.taxId, phone: client.phone, email: client.email, address: client.address },
        work: { id, name: work.name, address: [work.address || client.address, work.island || client.island].filter(Boolean).join(' · ') },
        consent: delivery.consent,
        signedAt: app.nowIso()
      };
      const signers = [['client', 'Cliente', client.name || client.company], ['tech', 'Técnico', work.owner ? app.teamName(work.owner) : '']];
      const fields = signers.map(([key, label, name]) => '<fieldset><legend>Firma del ' + label.toLowerCase() + '</legend><label class="field">Nombre<input id="delivery-' + key + '-name" maxlength="140" value="' + app.esc(name || '') +
        '"></label><canvas width="620" height="210" id="delivery-' + key + '-signature" aria-label="Área de firma: ' + label + '"></canvas>' + button('clear-' + key, 'Limpiar firma') + '</fieldset>').join('');
      const modal = frame(deliveryPreview(act, false) + '<div class="delivery-signatures">' + fields +
        '</div><label class="delivery-consent"><input type="checkbox" id="delivery-consent"> El cliente ha leído y acepta el texto de conformidad.</label><div class="delivery-feedback" role="status"></div>',
        button('edit', 'Editar entrega') + button('finish', 'Firmar y cerrar entrega', true));
      const pads = Object.fromEntries(signers.map(([key]) => [key, delivery.signature(app.$('#delivery-' + key + '-signature', modal))]));
      let finishing = false;
      modal.onclick = async event => {
        const target = event.target.closest('[data-delivery]');
        if (!target || finishing) return;
        const action = target.dataset.delivery;
        if (action === 'back' || action === 'edit') { editor(); return; }
        if (action.startsWith('clear-')) { pads[action.slice(6)].clear(); return; }
        const signatures = signers.map(([key]) => ({ name: app.$('#delivery-' + key + '-name', modal).value.trim(), image: pads[key].get() }));
        const feedback = app.$('.delivery-feedback', modal);
        if (!app.$('#delivery-consent', modal).checked || signatures.some(signature => !signature.name || !signature.image)) {
          feedback.textContent = 'Hace falta la conformidad y el nombre y la firma de las dos personas.';
          return;
        }
        finishing = true;
        target.disabled = true;
        feedback.textContent = 'Generando acta PDF…';
        try {
          const signedAt = app.nowIso();
          const signed = { ...act, signedAt, customerSignature: { ...signatures[0], signedAt }, technicianSignature: { ...signatures[1], signedAt } };
          await delivery.generatePdf(signed);
          if (!modal.isConnected) return;
          if (saveDelivery({ act: signed })) {
            app.render();
            openWorkDelivery(id);
            app.toast('Obra entregada. Acta firmada disponible.', 'good');
          } else feedback.textContent = 'No se cerró la entrega. Revisa el aviso antes de volver a intentarlo.';
        } catch (_) { feedback.textContent = 'No se pudo generar el acta. Las firmas siguen en pantalla para volver a intentarlo.'; }
        finally { finishing = false; target.disabled = false; }
      };
    }
    editor();
  }

  function handleEntregasAction(action, target) {
    if (action === 'work-delivery') { openWorkDelivery(target.dataset.id); return true; }
    return false;
  }

  return {
    handleEntregasAction,
    deliveryPanel
  };
};
