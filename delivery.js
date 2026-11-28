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

  window.GestionDelivery = { photos, checks, consent, limit, photoLabel, date, imageUrl, missing, compress, signature, details, generatePdf };
})();
