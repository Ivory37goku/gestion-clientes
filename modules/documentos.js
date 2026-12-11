(window.GestionClientesModules ||= Object.create(null))["documentos"] = function (app) {
  'use strict';

  function attachmentForm(item) {
    return '<section class="document-upload"><label class="field" for="document-file">Archivo de la factura o documento</label>' +
      '<input id="document-file" type="file" accept="image/*,application/pdf,.pdf"><label class="btn btn-sm document-camera">Hacer foto<input id="document-camera" type="file" accept="image/*" capture="environment"></label>' +
      '<p class="hint">' + (item.attachment ? 'Archivo actual: ' + app.esc(item.attachment.name) + '. Adjunta otro para reemplazarlo.' : 'Elige una foto o un PDF. Tamaño máximo del PDF: 2 MB.') + '</p>' +
      '<input type="hidden" name="invoiceId" value="' + app.esc(item.invoiceId || '') + '">' +
      '<details' + (item.url ? ' open' : '') + '><summary>Usar un enlace (opcional)</summary><label class="field">Enlace <input type="url" name="url" value="' + app.esc(item.url || '') + '"></label></details></section>';
  }

  function documentLink(value) {
    try { return ['http:', 'https:'].includes(new URL(value).protocol) ? new URL(value).href : ''; }
    catch (_) { return ''; }
  }

  function documentAction(item) {
    if (item.attachment) return '<button type="button" class="btn btn-sm" data-action="download-attachment" data-id="' + app.esc(item.id) + '">Descargar archivo</button>';
    const link = documentLink(item.url);
    return link ? '<a class="document-link btn btn-sm" href="' + app.esc(link) + '" target="_blank" rel="noopener">Abrir enlace ↗</a>' : '';
  }

  function attachmentImageUrl(attachment) {
    return /^[a-zA-Z0-9+/]+={0,2}$/.test(attachment.content || '') ? 'data:' + attachment.type + ';base64,' + attachment.content : '';
  }

  async function attachmentRequest(user, path, bytes) {
    const { data, error } = await app.cloudAuth.getSession();
    if (error) throw error;
    if (app.cloudUser !== user || data.session?.user.id !== user.id) throw new Error(app.accountMismatch);
    const url = new URL('./attachments', window.GESTION_CLIENTES_D1_CONFIG.syncWorkerUrl);
    url.searchParams.set('file', path.slice(user.id.length + 1));
    const result = await fetch(url, {
      method: bytes ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + data.session.access_token },
      body: bytes
    });
    if (app.cloudUser !== user) throw new Error(app.accountMismatch);
    if (!result.ok) throw new Error('D1 no pudo recuperar o guardar el adjunto.');
    return result;
  }

  async function attachmentContent(attachment) {
    if (attachment.content) return attachment.content;
    if (!attachment.path || !app.cloudAuth || !app.cloudUser || !app.canUseCloudData(app.cloudUser)
      || !attachment.path.startsWith(app.cloudUser.id + '/')) throw new Error('El adjunto necesita la conexión de su cuenta original.');
    const user = app.cloudUser;
    const result = await attachmentRequest(user, attachment.path);
    return app.toBase64Utf8(new Uint8Array(await result.arrayBuffer()));
  }

  async function prepareCloudAttachments(payload, user) {
    for (const document of payload.documents) {
      const file = document.attachment;
      if (!file?.content || app.cloudUser !== user) continue;
      if (!file.path && crypto.subtle) {
        try {
          const bytes = Uint8Array.from(atob(file.content), character => character.charCodeAt(0));
          const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
          const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
          const kind = file.type.split('/').pop();
          const path = user.id + '/' + hash + '.' + kind;
          if (app.cloudUser !== user) return;
          await attachmentRequest(user, path, bytes);
          const current = app.data.documents.find(row => row.id === document.id)?.attachment;
          if (current?.content === file.content && current.type === file.type) current.path = path;
          file.path = path;
        } catch (error) {
          console.warn('Se conserva el adjunto en la copia de datos.', error);
        }
      }
      if (file.path?.startsWith(user.id + '/')) delete file.content;
    }
  }

  async function portableBackupData({ missingAttachments } = {}) {
    const snapshot = app.clone(app.data);
    for (const document of snapshot.documents) {
      if (!document.attachment) continue;
      try {
        document.attachment.content = await attachmentContent(document.attachment);
        delete document.attachment.path;
      } catch (_) {
        if (missingAttachments) {
          missingAttachments.push({ documentId: document.id, name: document.attachment.name });
          delete document.attachment;
          continue;
        }
        throw new Error('Abre la nube de tu cuenta para incluir el adjunto «' + document.attachment.name + '» en la copia.');
      }
    }
    return snapshot;
  }

  async function downloadAttachment(attachment) {
    try {
      if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(attachment.type)) throw new Error('Formato no compatible');
      const name = String(attachment.name).replace(/[\\/:*?"<>|\u0000-\u001F]/g, '_');
      const bytes = Uint8Array.from(atob(await attachmentContent(attachment)), char => char.charCodeAt(0));
      if (!(await app.download(name, bytes, attachment.type))) app.toast('No se guardó el archivo.', 'bad');
    } catch (_) { app.toast('No se pudo abrir el archivo adjunto.', 'bad'); }
  }

  async function saveDocumentForm(form) {
    const submit = app.$('[type="submit"]', form);
    if (submit.disabled) return;
    const previous = app.data.documents.find(item => item.id === form.dataset.id);
    const file = app.$('#document-camera', form).files[0] || app.$('#document-file', form).files[0];
    const url = app.$('[name="url"]', form).value.trim();
    let attachment = previous?.attachment;
    submit.disabled = true;
    try {
      if (file) {
        const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
        const pdf = String.fromCharCode(...header.slice(0, 5)) === '%PDF-';
        if (pdf) {
          if (file.size > 2 * 1024 * 1024) throw new Error('El PDF supera los 2 MB. Reduce el tamaño del archivo e inténtalo de nuevo.');
          attachment = { type: 'application/pdf', name: file.name.replace(/(?:\.pdf)?$/i, '.pdf'), content: app.toBase64Utf8(new Uint8Array(await file.arrayBuffer())) };
        } else {
          const image = await window.GestionDelivery.compress(file, { maxDimension: 2000, maxLength: 700000 });
          attachment = { type: 'image/jpeg', name: (file.name.replace(/\.[^.]+$/, '') || 'documento') + '.jpg', content: image.split(',')[1] };
        }
      }
      if (!attachment && !documentLink(url)) throw new Error('Adjunta una fotografía o un PDF, o indica un enlace válido.');
      if (form.isConnected) app.saveEntity(form, { attachment, url });
    } catch (error) {
      app.toast(error.message || 'No se pudo guardar el archivo adjunto.', 'bad');
    } finally { submit.disabled = false; }
  }

  function handleDocumentosAction(action, target) {
    if (action === 'download-attachment') {
      const document = app.data.documents.find(item => item.id === target.dataset.id);
      if (document?.attachment) downloadAttachment(document.attachment);
      return true;
    }
    if (action === 'invoice-attachment') {
      const invoice = app.data.invoices.find(item => item.id === target.dataset.id);
      if (invoice) app.openForm('document', null, { kind: 'Factura', title: invoice.number || '', invoiceId: invoice.id, clientId: invoice.clientId, workId: invoice.workId });
      return true;
    }
    return false;
  }

  return {
    handleDocumentosAction,
    attachmentContent,
    attachmentForm,
    attachmentImageUrl,
    documentAction,
    portableBackupData,
    prepareCloudAttachments,
    saveDocumentForm
  };
};
