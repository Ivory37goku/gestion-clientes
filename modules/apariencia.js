(window.GestionClientesModules ||= Object.create(null))["apariencia"] = function (app) {
  'use strict';

  const BRAND_PALETTES = [
    { id: 'solar', name: 'Solar premium', primary: '#A6D94A', secondary: '#557C35' },
    { id: 'emerald', name: 'Esmeralda', primary: '#34D399', secondary: '#047857' },
    { id: 'ocean', name: 'Océano', primary: '#38BDF8', secondary: '#0369A1' },
    { id: 'amber', name: 'Ámbar', primary: '#FBBF24', secondary: '#B45309' },
    { id: 'violet', name: 'Violeta', primary: '#A78BFA', secondary: '#6D28D9' },
    { id: 'coral', name: 'Coral', primary: '#FB7185', secondary: '#BE123C' }
  ];
  const BRAND_ICON_SYMBOLS = [
    { id: 'panel', name: 'Panel solar' }, { id: 'sun', name: 'Sol' },
    { id: 'bolt', name: 'Energía' }, { id: 'monogram', name: 'Solo iniciales' }
  ];
  const BRAND_ICON_SHAPES = [{ id: 'rounded', name: 'Redondeado' }, { id: 'circle', name: 'Circular' }, { id: 'square', name: 'Cuadrado' }];

  const isHexColor = value => /^#[0-9a-f]{6}$/i.test(String(value || ''));
  function normalizeBranding(value) {
    const source = value && typeof value === 'object' ? value : {};
    const palette = BRAND_PALETTES.find(item => item.id === source.palette) || BRAND_PALETTES[0];
    const monogram = String(source.monogram || 'GC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase() || 'GC';
    const logoData = typeof source.logoData === 'string' && source.logoData.length <= 1250000 && /^data:image\/(?:png|webp|jpe?g);base64,/i.test(source.logoData) ? source.logoData : '';
    return {
      appName: String(source.appName || 'Gestión Clientes').trim().slice(0, 40) || 'Gestión Clientes',
      tagline: String(source.tagline == null ? 'CLIENTES · OBRAS · FOTOVOLTAICA' : source.tagline).trim().slice(0, 54),
      palette: BRAND_PALETTES.some(item => item.id === source.palette) ? source.palette : source.palette === 'custom' ? 'custom' : 'solar',
      primaryColor: isHexColor(source.primaryColor) ? source.primaryColor : palette.primary,
      secondaryColor: isHexColor(source.secondaryColor) ? source.secondaryColor : palette.secondary,
      monogram,
      iconSymbol: BRAND_ICON_SYMBOLS.some(item => item.id === source.iconSymbol) ? source.iconSymbol : 'panel',
      iconShape: BRAND_ICON_SHAPES.some(item => item.id === source.iconShape) ? source.iconShape : 'rounded',
      logoBackground: ['dark', 'light', 'transparent'].includes(source.logoBackground) ? source.logoBackground : 'dark',
      logoData
    };
  }

  function brandInkColor(brand) {
    const luminance = hex => {
      const channels = String(hex).slice(1).match(/.{2}/g).map(pair => parseInt(pair, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4));
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    return luminance(brand.primaryColor) > 0.39 ? '#102018' : '#F8FAFC';
  }
  function traceBrandIconShape(ctx, size, shape) {
    const inset = size * 0.045;
    const side = size - inset * 2;
    ctx.beginPath();
    if (shape === 'circle') ctx.arc(size / 2, size / 2, side / 2, 0, Math.PI * 2);
    else if (shape === 'square') ctx.rect(inset, inset, side, side);
    else if (typeof ctx.roundRect === 'function') ctx.roundRect(inset, inset, side, side, size * 0.22);
    else {
      const radius = size * 0.22;
      ctx.moveTo(inset + radius, inset); ctx.lineTo(inset + side - radius, inset); ctx.quadraticCurveTo(inset + side, inset, inset + side, inset + radius);
      ctx.lineTo(inset + side, inset + side - radius); ctx.quadraticCurveTo(inset + side, inset + side, inset + side - radius, inset + side);
      ctx.lineTo(inset + radius, inset + side); ctx.quadraticCurveTo(inset, inset + side, inset, inset + side - radius);
      ctx.lineTo(inset, inset + radius); ctx.quadraticCurveTo(inset, inset, inset + radius, inset);
    }
    ctx.closePath();
  }
  function createBrandIcon(brand) {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return './icon-512.png';
    const ink = brandInkColor(brand);
    ctx.save();
    traceBrandIconShape(ctx, size, brand.iconShape);
    ctx.clip();
    const gradient = ctx.createLinearGradient(20, 25, 492, 487);
    gradient.addColorStop(0, brand.secondaryColor);
    gradient.addColorStop(1, brand.primaryColor);
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(255,255,255,.09)'; ctx.beginPath(); ctx.arc(390, 105, 185, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 15; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (brand.iconSymbol === 'sun') {
      const cx = size / 2; const cy = size * 0.34;
      ctx.beginPath(); ctx.arc(cx, cy, 49, 0, Math.PI * 2); ctx.fill();
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(angle) * 72, cy + Math.sin(angle) * 72); ctx.lineTo(cx + Math.cos(angle) * 100, cy + Math.sin(angle) * 100); ctx.stroke();
      }
    } else if (brand.iconSymbol === 'bolt') {
      ctx.beginPath(); ctx.moveTo(290, 85); ctx.lineTo(166, 272); ctx.lineTo(244, 272); ctx.lineTo(213, 399); ctx.lineTo(354, 206); ctx.lineTo(274, 206); ctx.closePath(); ctx.fill();
    } else if (brand.iconSymbol === 'panel') {
      ctx.beginPath(); ctx.moveTo(131, 119); ctx.lineTo(382, 119); ctx.lineTo(344, 282); ctx.lineTo(165, 282); ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill(); ctx.stroke();
      ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(212, 124); ctx.lineTo(197, 278); ctx.moveTo(296, 124); ctx.lineTo(313, 278); ctx.moveTo(145, 198); ctx.lineTo(363, 198); ctx.stroke();
      ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(255, 284); ctx.lineTo(255, 318); ctx.moveTo(201, 322); ctx.lineTo(309, 322); ctx.stroke();
    }
    ctx.shadowColor = 'rgba(0,0,0,.2)'; ctx.shadowBlur = 10; ctx.fillStyle = ink;
    const monogram = brand.monogram || 'GC';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 ' + (brand.iconSymbol === 'monogram' ? 186 : 94) + 'px system-ui, sans-serif';
    ctx.fillText(monogram, size / 2, brand.iconSymbol === 'monogram' ? 268 : 426, 360);
    ctx.restore();
    try { return canvas.toDataURL('image/png'); } catch (_) { return './icon-512.png'; }
  }
  function brandIconDataUrl(brand) {
    const signature = [brand.primaryColor, brand.secondaryColor, brand.monogram, brand.iconSymbol, brand.iconShape].join('|');
    if (signature !== app.brandIconCacheKey) { app.brandIconCacheKey = signature; app.brandIconCacheData = createBrandIcon(brand); }
    return app.brandIconCacheData || './icon-512.png';
  }
  function applyBranding() {
    const brand = normalizeBranding(app.data.company.branding);
    app.data.company.branding = brand;
    const root = document.documentElement;
    const rgb = brand.primaryColor.slice(1).match(/.{2}/g).map(value => parseInt(value, 16)).join(' ');
    root.style.setProperty('--brand', brand.primaryColor);
    root.style.setProperty('--brand-secondary', brand.secondaryColor);
    root.style.setProperty('--brand-rgb', rgb);
    root.style.setProperty('--brand-ink', brandInkColor(brand));
    const mark = app.$('#app-brand-mark');
    const image = app.$('#app-brand-icon');
    const icon = brandIconDataUrl(brand);
    // Keep the app chrome on the compact generated mark. The complete company
    // logo is reserved for the brand preview and customer-facing documents.
    if (image) image.src = icon;
    if (mark) {
      mark.classList.remove('has-logo');
      mark.dataset.iconShape = brand.iconShape;
      mark.removeAttribute('data-logo-background');
    }
    const brandName = app.$('#app-brand-name'); if (brandName) brandName.textContent = brand.appName;
    const tagline = app.$('#app-brand-tagline'); if (tagline) tagline.textContent = brand.tagline;
    const appMeta = app.$('#app-name-meta'); if (appMeta) appMeta.content = brand.appName;
    const themeMeta = app.$('meta[name="theme-color"]'); if (themeMeta) themeMeta.content = brand.primaryColor;
    app.$$('[data-brand-favicon]').forEach(link => { link.href = icon; link.type = 'image/png'; });
  }

  function readBrandingDraft(form) {
    const values = {};
    new FormData(form).forEach((value, key) => { if (typeof value === 'string') values[key] = value.trim(); });
    values.logoData = app.brandLogoDraft;
    return normalizeBranding(values);
  }
  function updateBrandingPreview() {
    const form = app.$('#branding-form');
    if (!form) return;
    const brand = readBrandingDraft(form);
    const rgb = brand.primaryColor.slice(1).match(/.{2}/g).map(value => parseInt(value, 16)).join(' ');
    const root = document.documentElement;
    root.style.setProperty('--brand', brand.primaryColor);
    root.style.setProperty('--brand-secondary', brand.secondaryColor);
    root.style.setProperty('--brand-rgb', rgb);
    root.style.setProperty('--brand-ink', brandInkColor(brand));
    app.$('#brand-preview-name').textContent = brand.appName;
    app.$('#brand-preview-tagline').textContent = brand.tagline || 'VISTA PREVIA DE MARCA';
    const appBrandName = app.$('#app-brand-name'); if (appBrandName) appBrandName.textContent = brand.appName;
    const appTagline = app.$('#app-brand-tagline'); if (appTagline) appTagline.textContent = brand.tagline;
    const previewMark = app.$('#brand-preview-mark');
    const previewImage = app.$('#brand-preview-icon');
    if (previewImage) previewImage.src = brandIconDataUrl(brand);
    if (previewMark) {
      previewMark.classList.remove('has-logo');
      previewMark.dataset.iconShape = brand.iconShape;
      previewMark.removeAttribute('data-logo-background');
    }
    const iconPreview = app.$('#brand-icon-preview');
    if (iconPreview) iconPreview.src = brandIconDataUrl(brand);
    const appIcon = app.$('#app-brand-icon'); if (appIcon) appIcon.src = brandIconDataUrl(brand);
    const appMark = app.$('#app-brand-mark');
    if (appMark) {
      appMark.classList.remove('has-logo');
      appMark.dataset.iconShape = brand.iconShape;
      appMark.removeAttribute('data-logo-background');
    }
    const logoPreview = app.$('#brand-logo-preview');
    if (logoPreview) {
      logoPreview.replaceChildren();
      if (brand.logoData) { const logo = new Image(); logo.src = brand.logoData; logo.alt = 'Vista previa del logo'; logoPreview.appendChild(logo); }
      else { const placeholder = document.createElement('span'); placeholder.textContent = 'Sin logo'; logoPreview.appendChild(placeholder); }
    }
    const primaryLabel = app.$('#brand-primary') && app.$('#brand-primary').nextElementSibling;
    const secondaryLabel = app.$('#brand-secondary') && app.$('#brand-secondary').nextElementSibling;
    if (primaryLabel) primaryLabel.textContent = brand.primaryColor.toUpperCase();
    if (secondaryLabel) secondaryLabel.textContent = brand.secondaryColor.toUpperCase();
    app.$$('.brand-palette-option').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.palette === brand.palette)));
  }
  function readImageAsBrandLogo(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\/(png|jpeg|webp)$/i.test(file.type)) return reject(new Error('Elige una imagen PNG, JPG o WebP.'));
      if (file.size > 8 * 1024 * 1024) return reject(new Error('La imagen supera los 8 MB. Reduce su tamaño y vuelve a intentarlo.'));
      const image = new Image();
      const objectUrl = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) return reject(new Error('No se pudo procesar la imagen en este dispositivo.'));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let result = canvas.toDataURL('image/webp', 0.86);
        if (!result.startsWith('data:image/webp')) result = canvas.toDataURL('image/png');
        if (result.length > 1200000) {
          const reduced = document.createElement('canvas');
          const fit = 384 / Math.max(canvas.width, canvas.height);
          reduced.width = Math.max(1, Math.round(canvas.width * fit));
          reduced.height = Math.max(1, Math.round(canvas.height * fit));
          const reducedContext = reduced.getContext('2d');
          if (!reducedContext) return reject(new Error('No se pudo reducir la imagen.'));
          reducedContext.drawImage(canvas, 0, 0, reduced.width, reduced.height);
          result = reduced.toDataURL('image/webp', 0.78);
          if (!result.startsWith('data:image/webp')) result = reduced.toDataURL('image/png');
        }
        if (result.length > 1250000) return reject(new Error('El archivo sigue ocupando demasiado. Prueba con un logo más sencillo.'));
        resolve(result);
      };
      image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('No se pudo abrir la imagen seleccionada.')); };
      image.src = objectUrl;
    });
  }
  function downloadBrandIcon(brand) {
    const dataUrl = brandIconDataUrl(brand);
    if (!dataUrl.startsWith('data:image/png;base64,')) { app.toast('No se pudo generar el icono en este dispositivo.', 'bad'); return; }
    const encoded = dataUrl.slice(dataUrl.indexOf(',') + 1);
    if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
      window.AndroidBridge.saveFile(encoded, 'icono-marca.png', 'image/png', String(Date.now()));
    } else if (window.GestionClientesDesktopBridge && typeof window.GestionClientesDesktopBridge.saveFile === 'function') {
      window.GestionClientesDesktopBridge.saveFile('icono-marca.png', 'image/png', encoded).then(saved => app.toast(saved ? 'Icono PNG guardado.' : 'No se guardó el icono.', saved ? 'good' : 'bad'));
    } else {
      const link = document.createElement('a'); link.href = dataUrl; link.download = 'icono-marca.png'; link.click();
    }
  }
  function renderBrandSettings(nav) {
    const brand = normalizeBranding(app.data.company.branding);
    app.brandLogoDraft = brand.logoData;
    const palettes = BRAND_PALETTES.map(item => '<button type="button" class="brand-palette-option" data-action="brand-palette" data-palette="' + item.id + '" aria-pressed="' + (brand.palette === item.id) + '"><span class="brand-palette-swatch" style="--swatch-primary:' + item.primary + ';--swatch-secondary:' + item.secondary + '"></span><span><strong>' + app.esc(item.name) + '</strong><small>' + app.esc(item.primary.toUpperCase()) + '</small></span></button>').join('');
    const symbolOptions = BRAND_ICON_SYMBOLS.map(item => '<option value="' + item.id + '"' + (brand.iconSymbol === item.id ? ' selected' : '') + '>' + app.esc(item.name) + '</option>').join('');
    const shapeOptions = BRAND_ICON_SHAPES.map(item => '<option value="' + item.id + '"' + (brand.iconShape === item.id ? ' selected' : '') + '>' + app.esc(item.name) + '</option>').join('');
    const logoPreview = brand.logoData ? '<img src="' + brand.logoData + '" alt="Logo actual">' : '<span>Sin logo</span>';
    return app.header('IDENTIDAD VISUAL', 'Tu marca', 'Personaliza los colores, el nombre y el icono que identifican a tu empresa.') + nav +
      '<form id="branding-form" class="brand-settings-layout"><div class="stack">' +
      '<section class="card brand-settings-card"><div class="card-head"><div><h2>Nombre e identidad</h2><p>Aparecen en la aplicación y en la propuesta que compartes con el cliente.</p></div></div><div class="fields">' +
      app.settingsField('appName', 'Nombre visible de la app', brand.appName, 'text', 'full', 'Mi empresa') +
      app.settingsField('tagline', 'Línea descriptiva', brand.tagline, 'text', 'full', 'INSTALACIONES · SERVICIO · ENERGÍA') +
      app.settingsField('monogram', 'Iniciales del icono', brand.monogram, 'text', '', 'GC') +
      '<div class="field"><label for="brand-symbol">Símbolo del icono</label><select id="brand-symbol" name="iconSymbol">' + symbolOptions + '</select></div>' +
      '<div class="field"><label for="brand-shape">Forma del icono</label><select id="brand-shape" name="iconShape">' + shapeOptions + '</select></div></div></section>' +
      '<section class="card brand-settings-card"><div class="card-head"><div><h2>Paleta de color</h2><p>El color elegido se aplica a los botones, indicadores y detalles de toda la app.</p></div></div><input id="brand-palette-id" name="palette" type="hidden" value="' + app.esc(brand.palette) + '"><div class="brand-palette-grid">' + palettes + '</div><div class="brand-colors-row"><div class="field"><label for="brand-primary">Color principal</label><div class="brand-color-input"><input id="brand-primary" name="primaryColor" type="color" value="' + app.esc(brand.primaryColor) + '"><span>' + app.esc(brand.primaryColor.toUpperCase()) + '</span></div></div><div class="field"><label for="brand-secondary">Color secundario</label><div class="brand-color-input"><input id="brand-secondary" name="secondaryColor" type="color" value="' + app.esc(brand.secondaryColor) + '"><span>' + app.esc(brand.secondaryColor.toUpperCase()) + '</span></div></div></div></section>' +
      '<section class="card brand-settings-card"><div class="card-head"><div><h2>Logo de empresa</h2><p>Se adapta automáticamente y se incluye en los documentos imprimibles.</p></div></div><div class="brand-logo-row"><div class="brand-logo-preview" id="brand-logo-preview">' + logoPreview + '</div><div class="brand-logo-actions"><label class="btn" for="brand-logo-file">Subir logo</label><input id="brand-logo-file" type="file" accept="image/png,image/jpeg,image/webp" hidden><button type="button" class="btn btn-quiet" data-action="brand-remove-logo">Quitar logo</button><div class="field"><label for="brand-logo-background">Fondo del logo</label><select id="brand-logo-background" name="logoBackground"><option value="dark"' + (brand.logoBackground === 'dark' ? ' selected' : '') + '>Oscuro</option><option value="light"' + (brand.logoBackground === 'light' ? ' selected' : '') + '>Claro</option><option value="transparent"' + (brand.logoBackground === 'transparent' ? ' selected' : '') + '>Transparente</option></select></div><small class="hint">PNG, JPG o WebP. La imagen se reduce antes de guardarla.</small></div></div></section>' +
      '<div class="head-actions brand-save-actions"><button class="btn btn-primary" type="submit">Guardar identidad</button><button class="btn" type="button" data-action="brand-reset">Descartar cambios</button></div></div>' +
      '<aside class="card brand-preview-card"><p class="eyebrow">VISTA PREVIA</p><div class="brand-preview-lockup"><span class="brand-preview-mark" id="brand-preview-mark"><img id="brand-preview-icon" alt=""></span><span><strong id="brand-preview-name"></strong><small id="brand-preview-tagline"></small></span></div><div class="brand-preview-device"><div class="brand-preview-top"><span>Resumen</span><i></i></div><div class="brand-preview-hero"><small>INSTALACIONES FOTOVOLTAICAS</small><strong>Controla tu empresa<br>con tu identidad</strong><span class="brand-preview-cta">Crear presupuesto</span></div><div class="brand-preview-bars"><i></i><i></i><i></i></div></div><div class="brand-icon-download"><img id="brand-icon-preview" alt="Vista previa del icono generado"><div><strong>Icono de aplicación</strong><small>PNG de 512 × 512 px</small><button class="text-link" type="button" data-action="brand-download-icon">Descargar icono</button></div></div><p class="modal-note">Tu identidad se guarda con los datos de empresa, la copia JSON y la sincronización privada.</p></aside></form>';
  }

  function handleAparienciaAction(action, target) {
    if (action === 'brand-palette') {
      const form = target.closest('#branding-form');
      const palette = BRAND_PALETTES.find(item => item.id === target.dataset.palette);
      if (!form || !palette) return true;
      app.$('[name="palette"]', form).value = palette.id;
      app.$('[name="primaryColor"]', form).value = palette.primary;
      app.$('[name="secondaryColor"]', form).value = palette.secondary;
      updateBrandingPreview();
      return true;
    }
    if (action === 'brand-remove-logo') {
      app.brandLogoDraft = '';
      const input = app.$('#brand-logo-file'); if (input) input.value = '';
      updateBrandingPreview();
      return true;
    }
    if (action === 'brand-reset') { app.render(); app.toast('Cambios de marca descartados.', 'good'); return true; }
    if (action === 'brand-download-icon') { const form = app.$('#branding-form'); if (form) downloadBrandIcon(readBrandingDraft(form)); return true; }
    return false;
  }

  return {
    handleAparienciaAction,
    BRAND_PALETTES,
    applyBranding,
    brandIconDataUrl,
    normalizeBranding,
    readBrandingDraft,
    readImageAsBrandLogo,
    renderBrandSettings,
    updateBrandingPreview
  };
};
