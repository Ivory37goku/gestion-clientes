(window.GestionClientesModules ||= Object.create(null))["asistente"] = function (app) {
  'use strict';

  const ASSISTANT_TASKS = {
    quote: 'Revisa las partidas y el margen proporcionado. Señala costes pendientes y posibles duplicados. Sugiere mejoras sin inventar precios.',
    document: 'Resume el archivo. Si adjunto una imagen de factura, extrae proveedor, fecha, número, base, IGIC y total. Marca lo que no se lea con claridad.',
    invoice: 'Revisa la factura, importes e IGIC registrados. Propón un aviso de cobro si corresponde.',
    work: 'Prepara una lista de materiales por revisar, próximos pasos y un borrador breve de entrega según los datos disponibles.',
    inbox: 'Redacta un borrador profesional de WhatsApp. Entrega el borrador ahora usando los datos proporcionados y marcadores como [nombre] para lo que falte.',
    lead: 'Resume la oportunidad y propone siguientes pasos y un borrador para pedir los datos que falten.',
    client: 'Resume la ficha y propone los siguientes pasos.',
    task: 'Ordena esta tarea en pasos prácticos e identifica lo que falta por confirmar.'
  };

  const assistantPending = new Map();
  let assistantRequestId = 0;
  window.__gcAssistantResult = (id, raw) => {
    const complete = assistantPending.get(id);
    if (!complete) return;
    try { complete(JSON.parse(raw)); } catch (_) { complete({ error: 'Respuesta del PC no válida.' }); }
  };

  function askAssistantPc(body) {
    return new Promise(resolve => {
      const id = String(++assistantRequestId);
      const done = value => { clearTimeout(timer); assistantPending.delete(id); resolve(value); };
      const timer = setTimeout(() => done({ error: 'El PC tardó demasiado en responder.' }), body ? 190000 : 14000);
      assistantPending.set(id, done);
      try { window.AndroidBridge.assistantRequest(id, body ? JSON.stringify(body) : null); }
      catch (_) { done({ error: 'No se pudo conectar con el PC.' }); }
    });
  }

  function assistantButton(type, id, label = 'Ayuda con esta ficha') {
    if ((!window.GestionClientesDesktopBridge?.assistantAsk && !window.AndroidBridge?.assistantRequest) || !ASSISTANT_TASKS[type]) return '';
    return '<button type="button" class="btn btn-sm" data-action="local-assistant" data-type="' + app.esc(type) + '" data-id="' + app.esc(id || '') + '">' + label + '</button>';
  }

  function assistantContext(type, item) {
    if (!item) return {};
    if (type === 'quote' || type === 'invoice') {
      const items = Array.isArray(item.items) ? item.items : [];
      const base = items.length ? app.quoteBase(items) : app.num(item.amount);
      return { numero: item.number, estado: item.status, base, igicPorcentaje: item.taxRate, total: app.total(item),
        margenCalculado: type === 'quote' ? app.quoteProfitStats(items, base) : undefined,
        partidas: items.map(({ description, quantity, unit, unitPrice, unitCost }) => ({ description, quantity, unit, unitPrice, unitCost })) };
    }
    if (type === 'work') return {
      obra: item.name, isla: item.island, estado: item.status, avance: item.progress, notas: item.notes,
      tareas: app.data.tasks.filter(task => task.workId === item.id).map(({ title, status, due }) => ({ title, status, due })),
      entregada: Boolean(item.delivery?.act),
      equiposEntrega: item.delivery?.act?.equipment || item.delivery?.draft?.equipment
    };
    if (type === 'document') return { titulo: item.title, tipo: item.kind, notas: item.notes, archivo: item.attachment?.name };
    return { asunto: item.title || item.name, estado: item.stage || item.status, notas: item.notes, descripcion: item.description };
  }

  async function openAssistant(type, id) {
    const mobile = window.AndroidBridge?.assistantRequest ? window.AndroidBridge : null;
    const bridge = mobile ? { assistantStatus: () => askAssistantPc(null), assistantAsk: askAssistantPc } : window.GestionClientesDesktopBridge;
    const task = ASSISTANT_TASKS[type];
    if (!bridge?.assistantAsk || !task) return;
    const item = app.data[app.TYPE_COLLECTION[type]]?.find(record => record.id === id);
    const attachment = type === 'document' && item?.attachment;
    const image = /^image\/(jpeg|png|webp)$/.test(attachment?.type) ? await app.attachmentContent(attachment).catch(() => '') : '';
    const context = JSON.stringify(assistantContext(type, item));
    const mount = app.$('#modal-root');
    mount.innerHTML = '<div class="modal-backdrop"><section class="modal assistant-modal" role="dialog" aria-modal="true" aria-labelledby="assistant-title">' +
      '<div class="modal-head"><h2 id="assistant-title">Asistente local</h2><button type="button" class="close-btn" data-assistant="back" aria-label="Cerrar">×</button></div>' +
      '<div class="modal-body"><p class="modal-note" role="status" data-assistant-status>Comprobando Ollama…</p>' +
      (mobile ? '<details data-assistant-pair><summary>Emparejar con el PC</summary><label class="field">Código del PC<input type="password" autocomplete="off" maxlength="160" data-assistant-code></label><button type="button" class="btn btn-sm" data-assistant="pair">Conectar</button> <button type="button" class="btn btn-sm" data-assistant="unpair">Desvincular</button></details>' : '<details><summary>Usar desde Android</summary><div data-assistant-lan></div></details>') +
      '<label class="field">¿Qué quieres revisar?<textarea maxlength="4000" rows="4" data-assistant-prompt>' + app.esc(task) + '</textarea></label>' +
      (item ? '<label class="assistant-check"><input type="checkbox" data-assistant-context checked> Usar datos de esta ficha</label>' : '') +
      (image ? '<label class="assistant-check"><input type="checkbox" data-assistant-image checked> Leer la foto adjunta</label>' : '') +
      (attachment?.type === 'application/pdf' ? '<p class="hint">Para leer el contenido, adjunta una foto de la factura. Este asistente no interpreta el PDF directamente.</p>' : '') +
      '<label class="field" hidden data-assistant-result>Respuesta para revisar<textarea readonly rows="10" data-assistant-answer></textarea></label></div>' +
      '<div class="modal-foot"><button type="button" class="btn" data-assistant="back">Volver</button><div>' +
      '<button type="button" class="btn" data-assistant="copy" hidden>Copiar respuesta</button><button type="button" class="btn btn-primary" data-assistant="ask" disabled>Consultar</button></div></div></section></div>';
    const modal = app.$('.assistant-modal', mount);
    const status = app.$('[data-assistant-status]', modal);
    const ask = app.$('[data-assistant="ask"]', modal);
    const answer = app.$('[data-assistant-answer]', modal);
    const copy = app.$('[data-assistant="copy"]', modal);
    modal.onclick = async event => {
      const button = event.target.closest('[data-assistant]');
      if (!button || button.disabled) return;
      if (button.dataset.assistant === 'back') {
        if (item) app.renderDetail(type, id);
        else { mount.innerHTML = ''; app.render(); }
        return;
      }
      const action = button.dataset.assistant;
      if (mobile && (action === 'pair' || action === 'unpair')) {
        const input = app.$('[data-assistant-code]', modal);
        if (action === 'pair' && !input.value.trim()) { status.textContent = 'Pega el código que muestra el PC.'; return; }
        if (!mobile.assistantPair(action === 'unpair' ? '' : input.value)) { status.textContent = 'Ese código no es válido.'; return; }
        input.value = '';
        await checkAssistant();
        return;
      }
      if (!mobile && action === 'lan-start') {
        button.disabled = true;
        const result = await bridge.assistantLanStart(app.$('[data-assistant-address]', modal).value);
        await renderAssistantLan(result.error);
        return;
      }
      if (!mobile && action === 'lan-stop') { await bridge.assistantLanStop(); await renderAssistantLan(); return; }
      if (!mobile && action === 'lan-copy') {
        const field = app.$('[data-assistant-lan-code]', modal);
        try { await navigator.clipboard.writeText(field.value); }
        catch (_) { field.focus(); field.select(); }
        return;
      }
      if (button === copy) {
        try { await navigator.clipboard.writeText(answer.value); status.textContent = 'Respuesta copiada.'; }
        catch (_) { answer.focus(); answer.select(); status.textContent = 'Respuesta seleccionada. Pulsa Ctrl+C para copiarla.'; }
        return;
      }
      const prompt = app.$('[data-assistant-prompt]', modal).value.trim();
      if (!prompt) { status.textContent = 'Escribe la consulta primero.'; return; }
      const includeContext = app.$('[data-assistant-context]', modal)?.checked;
      const includeImage = app.$('[data-assistant-image]', modal)?.checked;
      ask.disabled = true;
      copy.hidden = true;
      app.$('[data-assistant-result]', modal).hidden = true;
      status.textContent = mobile ? 'El PC está generando la respuesta…' : 'Generando respuesta en este ordenador…';
      try {
        const request = { prompt: prompt + (includeContext ? '\n\nDatos de la ficha (JSON):\n' + context.slice(0, 13000) : ''), image: includeImage ? image : '' };
        const result = await bridge.assistantAsk(request);
        if (!modal.isConnected) return;
        if (!result.answer) throw new Error(result.error);
        answer.value = result.answer;
        app.$('[data-assistant-result]', modal).hidden = false;
        copy.hidden = false;
        status.textContent = 'Respuesta generada. Revísala antes de usarla.';
      } catch (error) { status.textContent = error.message || 'No se pudo completar la consulta.'; }
      finally { ask.disabled = false; }
    };
    async function renderAssistantLan(error) {
      const container = app.$('[data-assistant-lan]', modal);
      if (!container || !bridge.assistantLanStatus) return;
      const config = await bridge.assistantLanStatus();
      if (!modal.isConnected) return;
      if (config.code) {
        container.innerHTML = '<p class="hint">Copia este código y pégalo en el asistente de Android. Cambia al cerrar la app o detener el acceso.</p><label class="field">Código privado<input type="password" readonly data-assistant-lan-code value="' + app.esc(config.code) + '"></label><button type="button" class="btn btn-sm" data-assistant="lan-copy">Copiar código</button> <button type="button" class="btn btn-sm" data-assistant="lan-stop">Detener acceso</button>';
      } else {
        const options = (config.addresses || []).map(ip => '<option>' + app.esc(ip) + '</option>').join('');
        container.innerHTML = (error ? '<p role="status">' + app.esc(error) + '</p>' : '') + (options
          ? '<label class="field">Dirección del PC en tu Wi-Fi<select data-assistant-address>' + options + '</select></label><button type="button" class="btn btn-sm" data-assistant="lan-start">Activar emparejamiento</button>'
          : '<p class="hint">Conecta el PC a una red local para emparejar un móvil.</p>');
      }
    }
    async function checkAssistant() {
      ask.disabled = true;
      try {
        const state = await bridge.assistantStatus();
        if (!modal.isConnected) return;
        if (state.ready) {
          status.textContent = mobile ? 'Conectado a la IA de tu PC.' : 'Qwen3.5 4B disponible en este ordenador.';
          ask.disabled = false;
        } else if (mobile) {
          status.textContent = state.error || (state.paired ? 'Abre Ollama en el PC y comprueba que el modelo está descargado.' : 'Empareja este móvil con Gestión Clientes en el PC.');
          app.$('[data-assistant-pair]', modal).open = true;
        } else status.textContent = state.running ? 'Falta descargar el modelo local Qwen3.5 4B en Ollama.' : 'Abre Ollama en este ordenador y vuelve a abrir el asistente.';
      } catch (_) { status.textContent = 'No se pudo comprobar el motor local.'; }
    }
    void checkAssistant();
    if (!mobile) void renderAssistantLan();
  }

  function handleAsistenteAction(action, target) {
    if (action === 'local-assistant') { void openAssistant(target.dataset.type, target.dataset.id); return true; }
    return false;
  }

  return {
    handleAsistenteAction,
    assistantButton
  };
};
