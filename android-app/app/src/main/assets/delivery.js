(() => {
  'use strict';

  const photos = [
    ['installation', 'Instalación terminada'],
    ['panels', 'Paneles fotovoltaicos'],
    ['inverter', 'Inversor y baterías (si hay)'],
    ['board', 'Cuadro eléctrico'],
    ['serial', 'Números de serie'],
    ['extra', 'Adicionales o incidencias']
  ];
  const checks = [
    ['finished', 'Instalación finalizada'],
    ['operating', 'Equipos funcionando'],
    ['configured', 'Aplicación configurada'],
    ['clean', 'Zona limpia'],
    ['documents', 'Documentación entregada'],
    ['briefed', 'Cliente informado del funcionamiento']
  ];
  const consent = 'Confirmo que he recibido la instalación descrita en esta acta, he revisado su estado y he recibido una explicación de su funcionamiento. Las observaciones recogidas forman parte de esta entrega.';
  const limit = 16;
  const photoLabel = key => photos.find(([id]) => id === key)?.[1] || photos[5][1];
  const date = value => new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Atlantic/Canary' }).format(new Date(value));
  const imageUrl = (value, format) => typeof value === 'string' && value.startsWith('data:image/' + format + ';base64,') ? value : '';

  function missing(draft) {
    return [
      ...photos.slice(0, -1).filter(([id]) => !draft.photos.some(photo => photo.kind === id && imageUrl(photo.image, 'jpeg'))).map(([, label]) => 'Foto de ' + label.toLowerCase()),
      ...checks.filter(([id]) => !draft.checks[id]).map(([, label]) => label),
      ...(draft.equipment.trim() ? [] : ['Equipos instalados'])
    ];
  }

  async function compress(file, { maxDimension = 1100, maxLength = 105000 } = {}) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.77, 0.61, 0.44, 0.3]) {
        const result = canvas.toDataURL('image/jpeg', quality);
        if (result.length <= maxLength) return result;
      }
      throw new Error('La foto es demasiado compleja. Prueba una toma más cercana.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function signature(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#10243a';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    let pointer = null;
    let drawn = false;
    let last;
    const point = event => {
      const bounds = canvas.getBoundingClientRect();
      return [(event.clientX - bounds.left) * canvas.width / bounds.width,
        (event.clientY - bounds.top) * canvas.height / bounds.height];
    };
    canvas.onpointerdown = event => {
      if (pointer !== null || event.button !== 0) return;
      pointer = event.pointerId;
      last = point(event);
      canvas.setPointerCapture(pointer);
    };
    canvas.onpointermove = event => {
      if (pointer !== event.pointerId) return;
      const next = point(event);
      if (next[0] === last[0] && next[1] === last[1]) return;
      ctx.beginPath();
      ctx.moveTo(...last);
      ctx.lineTo(...next);
      ctx.stroke();
      drawn = true;
      last = next;
    };
    canvas.onlostpointercapture = () => { pointer = null; };
    return {
      clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; },
      get() { return drawn ? canvas.toDataURL('image/png') : ''; }
    };
  }

  function details(act) {
    return [
      ['Empresa instaladora', act.company],
      ['Cliente', act.client.name],
      ['NIF / CIF', act.client.taxId],
      ['Teléfono / correo', [act.client.phone, act.client.email].filter(Boolean).join(' · ')],
      ['Dirección del cliente', act.client.address],
      ['Obra', act.work.name],
      ['Emplazamiento', act.work.address],
      ['Fecha de entrega', date(act.signedAt)]
    ].filter(([, value]) => value);
  }

  async function generatePdf(act) {
    const pdf = await window.PDFLib.PDFDocument.create();
    pdf.setTitle('Acta de entrega');
    pdf.setCreationDate(new Date(act.signedAt));
    const width = 1190, height = 1684, margin = 92;
    let canvas, ctx, y;
    const pages = [];
    function start() {
      canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#0e655a';
      ctx.fillRect(0, 0, width, 16);
      ctx.fillStyle = '#163141';
      ctx.font = 'bold 46px sans-serif';
      ctx.fillText(pages.length ? 'Acta de entrega · continuación' : 'Acta de entrega y conformidad', margin, 120);
      ctx.font = '23px sans-serif';
      ctx.fillText('Gestión Clientes  ·  ' + (pages.length + 1), margin, height - 55);
      y = 180;
      pages.push(canvas);
    }
    function reserve(size) {
      if (y + size > height - 110) start();
    }
    function text(value, size, bold) {
      const font = (bold ? 'bold ' : '') + size + 'px sans-serif';
      for (const paragraph of String(value).split(/\r?\n/)) {
        let line = '';
        for (const word of paragraph.split(/\s+/)) {
          ctx.font = font;
          if (line && ctx.measureText(line + ' ' + word).width > width - 2 * margin) {
            drawLine(line);
            line = '';
          }
          for (const char of word) {
            if (ctx.measureText(line + char).width > width - 2 * margin) {
              drawLine(line);
              line = '';
            }
            line += char;
          }
          if (line) line += ' ';
        }
        drawLine(line.trimEnd());
      }
      function drawLine(line) {
        reserve(size + 12);
        ctx.fillStyle = bold ? '#0e655a' : '#163141';
        ctx.font = font;
        ctx.fillText(line, margin, y);
        y += size + 12;
      }
    }
    async function drawImage(url, x, top, maxWidth, maxHeight) {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
      const w = image.naturalWidth * scale;
      const h = image.naturalHeight * scale;
      ctx.drawImage(image, x + (maxWidth - w) / 2, top + (maxHeight - h) / 2, w, h);
    }
    start();
    details(act).forEach(([label, value]) => text(label + ' · ' + value, 27));
    for (const [label, value] of [['Equipos instalados', act.equipment], ['Comprobaciones', checks.filter(([key]) => act.checks[key]).map(([, label]) => label).join(' · ')], ['Observaciones', act.notes || 'Sin observaciones'], ['Conformidad', act.consent]]) {
      reserve(100);
      y += 20;
      text(label, 30, true);
      text(value, 26);
    }
    reserve(300);
    y += 22;
    text('Firmas', 30, true);
    for (const [index, signer] of [act.customerSignature, act.technicianSignature].entries()) {
      const x = margin + index * 510;
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(index ? 'Técnico' : 'Cliente', x, y);
      ctx.font = '24px sans-serif';
      ctx.fillText(signer.name, x, y + 33, 470);
      ctx.fillText(date(act.signedAt), x, y + 65, 470);
      await drawImage(imageUrl(signer.image, 'png'), x, y + 78, 450, 130);
    }
    y += 245;
    for (const [index, photo] of act.photos.entries()) {
      const url = imageUrl(photo.image, 'jpeg');
      if (!url) continue;
      reserve(474);
      text((index + 1) + ' · ' + photoLabel(photo.kind), 29, true);
      await drawImage(url, margin, y, width - 2 * margin, 405);
      y += 431;
    }
    for (const rendered of pages) {
      const image = await pdf.embedJpg(rendered.toDataURL('image/jpeg', 0.89));
      pdf.addPage([595, 842]).drawImage(image, { x: 0, y: 0, width: 595, height: 842 });
    }
    return pdf.save();
  }

  async function generateCustomerPdf(model) {
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const pdf = await PDFDocument.create();
    pdf.setTitle(model.title);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const supported = new Set(regular.getCharacterSet());
    const ink = rgb(0.08, 0.15, 0.2);
    const accent = rgb(0.05, 0.37, 0.33);
    const soft = rgb(0.91, 0.96, 0.95);
    const rule = rgb(0.82, 0.89, 0.88);
    const white = rgb(1, 1, 1);
    const margin = 44;
    const tableWidth = 595 - 2 * margin;
    const numericEdges = [369, 464, 541];
    function aligned(value, edge, baseline, font = regular, size = 10) {
      const safe = clean(value).replace(/\s+/g, ' ');
      page.drawText(safe, { x: edge - font.widthOfTextAtSize(safe, size), y: baseline, size, font, color: ink });
    }
    let page, y, inTable = false;
    function nextPage() {
      page = pdf.addPage([595, 842]);
      page.drawRectangle({ x: 0, y: 834, width: 595, height: 8, color: accent });
      page.drawText(String(pdf.getPageCount()), { x: 545, y: 24, size: 9, font: regular, color: ink });
      page.drawLine({ start: { x: margin, y: 38 }, end: { x: 595 - margin, y: 38 }, thickness: 0.7, color: rule });
      y = 792;
      if (inTable) tableHeader();
    }
    function reserve(height) {
      if (y - height < 42) nextPage();
    }
    function clean(value) {
      return Array.from(String(value ?? '').normalize('NFC').replace(/[\u00a0\u202f]/g, ' '),
        char => char === '\n' || char === '\r' || supported.has(char.codePointAt(0)) ? char : '?').join('');
    }
    function text(value, size = 11, font = regular, color = ink, width = tableWidth, inset = 0) {
      for (const paragraph of clean(value).split(/\r?\n/)) {
        let line = '';
        for (const word of paragraph.trim().split(/\s+/)) {
          const candidate = line ? line + ' ' + word : word;
          if (font.widthOfTextAtSize(candidate, size) <= width) { line = candidate; continue; }
          if (line) { drawLine(line); line = ''; }
          for (const character of word) {
            if (font.widthOfTextAtSize(line + character, size) > width) {
              drawLine(line);
              line = '';
            }
            line += character;
          }
        }
        drawLine(line);
      }
      function drawLine(line) {
        reserve(size + 6);
        if (line) page.drawText(line, { x: margin + inset, y, size, font, color });
        y -= size + 6;
      }
    }
    function heading(value) {
      reserve(48);
      y -= 10;
      text(value, 13, bold, accent);
    }
    nextPage();
    if (model.logo) {
      try {
        const image = new Image();
        image.src = model.logo;
        await image.decode();
        const scale = Math.min(1, 240 / image.naturalWidth, 120 / image.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        const logo = await pdf.embedPng(canvas.toDataURL('image/png'));
        const bounds = logo.scale(0.5);
        page.drawImage(logo, { x: margin, y: y - bounds.height, ...bounds });
        y -= bounds.height + 16;
      } catch (_) { /* A damaged logo must not prevent sharing the document. */ }
    }
    page.drawRectangle({ x: margin, y: y - 36, width: tableWidth, height: 54, color: accent });
    text(model.title, 22, bold, white, tableWidth - 24, 12);
    y -= 24;
    text(model.subject, 16, bold);
    heading('Datos del documento');
    model.fields.forEach(([label, value]) => text(label + ': ' + value));
    function tableHeader() {
      page.drawRectangle({ x: margin, y: y - 10, width: tableWidth, height: 24, color: soft });
      page.drawText('Concepto', { x: margin + 7, y, font: bold, size: 10, color: ink });
      ['Cantidad', 'Precio unit.', 'Importe'].forEach((value, i) => aligned(value, numericEdges[i], y, bold));
      y -= 25;
    }
    if (model.lines.length) {
      heading('Desglose de partidas');
      reserve(68);
      inTable = true;
      tableHeader();
      for (const [description, quantity, unitPrice, amount, category] of model.lines) {
        reserve(42);
        text(category, 9, regular, accent, 252, 7);
        [quantity, unitPrice, amount].forEach((value, i) => aligned(value, numericEdges[i], y, i === 2 ? bold : regular));
        text(description, 10, bold, ink, 252, 7);
        page.drawLine({ start: { x: margin, y: y + 3 }, end: { x: 595 - margin, y: y + 3 }, thickness: 0.5, color: rule });
        y -= 8;
      }
      inTable = false;
    }
    reserve(100);
    heading('Resumen de importes');
    model.totals.forEach(([label, value], i) => {
      const isTotal = i === model.totals.length - 1;
      if (isTotal) page.drawRectangle({ x: margin, y: y - 9, width: tableWidth, height: 25, color: soft });
      aligned(value, numericEdges[2], y, isTotal ? bold : regular, isTotal ? 14 : 11);
      text(label, isTotal ? 14 : 11, isTotal ? bold : regular, ink, 300, 7);
    });
    if (model.notes) { heading(model.notesLabel); text(model.notes); }
    if (model.solar.length) {
      heading('Estimación solar');
      model.solar.forEach(([label, value]) => text(label + ': ' + value));
    }
    return pdf.save();
  }

  window.GestionDelivery = { photos, checks, consent, limit, photoLabel, date, imageUrl, missing, compress, signature, details, generatePdf, generateCustomerPdf };
})();
