'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { openApp } = require('./fixture.cjs');

test('exports a partial backup only after listing the unavailable attachment', async t => {
  const { page, url } = await openApp(t);
  const documents = [
    { id: 'local', name: 'Local', attachment: { name: 'local.pdf', type: 'application/pdf', content: 'JVBERi0=' } },
    { id: 'cloud', name: 'Nube', attachment: { name: 'nube.pdf', type: 'application/pdf', path: 'example/file.pdf' } }
  ];
  await page.addInitScript(documents => {
    localStorage.setItem('gestion_clientes_data_v1', JSON.stringify({
      version: 1, company: {}, leads: [], clients: [], works: [], tasks: [], quotes: [], invoices: [], documents
    }));
  }, documents);
  await page.goto(url);
  await page.locator('button.nav-item[data-view="settings"]').click();
  await page.locator('[data-action="settings-tab"][data-tab="datos"]').click();
  const backup = page.getByRole('button', { name: 'Descargar copia JSON' });
  const cancel = page.waitForEvent('dialog').then(async dialog => {
    assert.match(dialog.message(), /nube\.pdf/);
    await dialog.dismiss();
  });
  await Promise.all([cancel, backup.click()]);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.waitForEvent('dialog').then(dialog => dialog.accept()),
    backup.click()
  ]);
  assert.match(download.suggestedFilename(), /copia-parcial-/);
  const payload = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
  assert.deepEqual(payload.missingAttachments, [{ documentId: 'cloud', name: 'nube.pdf' }]);
  assert.equal(payload.data.documents[0].attachment.content, 'JVBERi0=');
  assert.equal(payload.data.documents[1].id, 'cloud');
  assert.equal(payload.data.documents[1].attachment, undefined);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('gestion_clientes_data_v1')).documents[1].attachment.path), 'example/file.pdf');
});

test('validates client creation and keeps the record available after reload', async (t) => {
  const { page, url } = await openApp(t);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.locator('button.nav-item[data-view="clients"]').click();
  await page.locator('[data-action="new"][data-type="client"]').first().click();
  const form = page.locator('#entity-form');
  const submit = form.locator('button[type="submit"]');
  await submit.click();
  assert.equal(await form.locator('[name="company"]').evaluate(input => input.validity.valueMissing), true);
  await form.getByLabel('Empresa / nombre comercial').fill('Taller Ágil');
  await form.getByLabel('Persona de contacto').fill('Ana de Prueba');
  await submit.click();
  await page.locator('#view-root').getByText('Taller Ágil', { exact: true }).waitFor();
  await page.reload();
  await page.locator('button.nav-item[data-view="clients"]').click();
  const search = page.locator('#search-input');
  await search.fill('taller agil');
  await page.locator('#view-root').getByText('Taller Ágil', { exact: true }).waitFor();
  await search.fill('cliente inexistente');
  await page.getByText('No se encontraron resultados', { exact: true }).waitFor();
  assert.deepEqual(errors, []);
});

test('opens mobile navigation and reaches the agenda', async (t) => {
  const { page, url } = await openApp(t, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.goto(url);
  await page.locator('#menu-toggle').first().click();
  await page.locator('button.nav-item[data-view="agenda"]').click();
  await page.getByRole('heading', { name: 'Agenda', exact: true }).waitFor();
});

test('offers WhatsApp pairing only when the desktop connector is configured', async (t) => {
  const { page, url } = await openApp(t);
  const requests = [];
  await page.route('https://whatsapp.example.test/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/pair') requests.push(request.postDataJSON());
    await route.fulfill({ json: path === '/pair' ? { code: 'TEST1234' } : { status: 'idle' } });
  });
  await page.goto(url);
  await page.locator('button.nav-item[data-view="inbox"]').click();
  const panel = page.locator('#inbox-whatsapp');
  const config = panel.locator('[data-whatsapp-config]');
  const pairing = panel.locator('[data-whatsapp-pairing]');
  assert.equal(await pairing.count(), 0);
  assert.equal(await config.getAttribute('open'), null);
  await panel.getByText('Conector del ordenador (opcional)', { exact: true }).click();
  await panel.getByLabel('Dirección HTTPS').fill('https://whatsapp.example.test');
  await panel.getByLabel('Clave de acceso').fill('a'.repeat(32));
  await panel.getByRole('button', { name: 'Guardar conector' }).click();
  await panel.getByText('Vincular con número', { exact: true }).click();
  await panel.getByLabel('Número de WhatsApp con prefijo internacional').fill('+34 600 123 456');
  await panel.getByRole('button', { name: 'Obtener código' }).click();
  await pairing.getByText(/Código: TEST1234/).waitFor();
  assert.equal(await config.getAttribute('open'), null);
  assert.deepEqual(requests, [{ phone: '34600123456' }]);
});

test('shows a due lead in Modo llamadas and opens a prefilled contact form', async (t) => {
  const { page, url } = await openApp(t);
  await page.goto(url);
  await page.locator('button.nav-item[data-view="leads"]').click();
  await page.locator('[data-action="new"][data-type="lead"]').first().click();
  const form = page.locator('#entity-form');
  await form.getByLabel('Nombre de contacto').fill('María Solar');
  await form.getByLabel('Teléfono').fill('600123456');
  await form.getByLabel('Idioma de contacto').selectOption('de');
  await form.getByLabel('Nota fijada').fill('Contactar por la tarde');
  await form.getByLabel('Próximo seguimiento').fill('2026-01-01');
  await form.locator('button[type="submit"]').click();
  await form.waitFor({state:'detached'});
  const detail = page.getByRole('dialog', {name:'María Solar'});
  await detail.getByRole('button', {name:'Caliente'}).click();
  assert.equal(await detail.getByRole('button', {name:'Caliente'}).getAttribute('aria-pressed'), 'true');
  await detail.getByRole('button', {name:'Cerrar'}).click();
  await page.locator('button.nav-item[data-view="myday"]').click();
  await page.getByRole('heading', {name:'Modo llamadas'}).waitFor();
  await page.getByRole('heading', {name:'María Solar'}).waitFor();
  await page.getByText('Contactar por la tarde', {exact:false}).first().waitFor();
  const whatsapp = page.getByRole('link', {name:'WhatsApp',exact:true});
  assert.match(await whatsapp.getAttribute('href'), /^https:\/\/wa\.me\/34600123456/);
  await whatsapp.evaluate(link => link.addEventListener('click', event => event.preventDefault(), {once:true}));
  await whatsapp.click();
  await page.getByRole('heading', {name:'Registrar contacto'}).waitFor();
  assert.equal(await page.locator('#activity-kind').inputValue(), 'WhatsApp');
});

test('uses the redesigned contact queue to edit a message and snooze a lead', async (t) => {
  const { page, url } = await openApp(t);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.locator('[data-action="new"][data-type="lead"]').first().click();
  const form = page.locator('#entity-form');
  await form.getByLabel('Nombre de contacto').fill('Prueba de seguimiento');
  await form.getByLabel('Teléfono').fill('600123456');
  await form.getByLabel('Próximo seguimiento').fill('2020-01-01');
  await form.locator('button[type="submit"]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await page.locator('button.nav-item[data-view="dashboard"]').click();
  await page.locator('.cmd-hero [data-view="cola"]').click();
  const contact = page.locator('.cq-card').filter({ hasText: 'Prueba de seguimiento' });
  await contact.getByRole('heading', { name: 'Prueba de seguimiento' }).waitFor();
  const message = contact.getByLabel('Mensaje sugerido');
  await message.locator('..').locator('summary').click();
  await message.fill('Hola, te escribo por el estudio solar.');
  const whatsapp = contact.getByRole('link', { name: 'WhatsApp', exact: true });
  assert.match(new URL(await whatsapp.getAttribute('href')).searchParams.get('text'), /Hola, te escribo por el estudio solar\./);
  await whatsapp.evaluate(link => link.addEventListener('click', event => event.preventDefault(), { once: true }));
  await whatsapp.click();
  await page.getByRole('heading', { name: 'Registrar contacto' }).waitFor();
  assert.match(await page.locator('#activity-summary').inputValue(), /Hola, te escribo por el estudio solar\./);
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await contact.getByRole('button', { name: 'Posponer 2 días' }).click();
  await contact.waitFor({ state: 'detached' });
  await page.reload();
  await page.locator('#menu-toggle').first().click();
  await page.locator('button.nav-item[data-view="cola"]').click();
  await page.getByRole('heading', { name: 'Contactar hoy', exact: true }).waitFor();
  assert.equal(await contact.count(), 0);
  assert.deepEqual(errors, []);
});

test('creates a quote from the simplified mobile form and keeps the total visible', async (t) => {
  const { page, url } = await openApp(t, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.goto(url);
  const nav = async view => {
    await page.locator('#menu-toggle').first().click();
    await page.locator('button.nav-item[data-view="' + view + '"]').click();
  };
  await nav('clients');
  await page.locator('[data-action="new"][data-type="client"]').first().click();
  const form = page.locator('#entity-form');
  await form.getByLabel('Empresa / nombre comercial').fill('Taller Solar');
  await form.getByLabel('Persona de contacto').fill('Ana Pérez');
  await form.locator('button[type="submit"]').click();
  await form.waitFor({ state: 'detached' });
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await nav('quotes');
  await page.locator('[data-action="new"][data-type="quote"]').first().click();
  await form.getByRole('heading', { name: '1. Cliente y trabajo' }).waitFor();
  await form.locator('[name="clientId"]').selectOption(await form.locator('[name="clientId"] option').filter({ hasText: 'Ana Pérez' }).getAttribute('value'));
  await form.locator('[name="title"]').fill('Montaje de prueba');
  assert.equal(await form.locator('[data-catalog-search]').isVisible(), true);
  await form.getByRole('button', { name: 'Referencias de precios' }).click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'quote-reference-heading');
  for (const source of ['PREOC', 'CYPE', 'CIEC Canarias 2026']) {
    assert.match(await form.getByRole('link', { name: source, exact: true }).getAttribute('href'), /^https:\/\//);
  }
  await form.getByRole('button', { name: 'Desglose solar', exact: true }).click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'quote-solar-heading');
  await form.getByRole('button', { name: 'Catálogo', exact: true }).click();
  await form.locator('[data-action="add-catalog-quote-line"]').first().click();
  assert.ok(await form.getByLabel('Descripción', { exact: true }).inputValue());
  assert.ok(await form.locator('[data-quote-field="priceReference"]').inputValue());
  await form.getByRole('button', { name: 'Mis partidas' }).click();
  await form.getByLabel('Descripción', { exact: true }).fill('Montaje');
  await form.getByLabel('Cantidad').fill('2');
  await form.getByLabel('Precio de venta / unidad (€)').fill('100,00');
  await page.reload();
  await nav('quotes');
  await page.locator('[data-action="new"][data-type="quote"]').first().click();
  await form.getByRole('button', { name: 'Recuperar borrador' }).click();
  assert.equal(await form.locator('[name="title"]').inputValue(), 'Montaje de prueba');
  assert.match(await form.locator('[data-quote-footer-total]').textContent(), /214,00/);
  await form.getByRole('button', { name: 'Guardar presupuesto' }).click();
  await form.waitFor({ state: 'detached' });
  await page.getByText('Montaje de prueba', { exact: true }).first().waitFor();
  const detail = page.getByRole('dialog', { name: 'Montaje de prueba' });
  await detail.getByRole('button', { name: 'Editar', exact: true }).click();
  await form.getByRole('button', { name: 'Mis partidas' }).click();
  await form.getByLabel('Cantidad').fill('3');
  await form.getByRole('button', { name: 'Guardar presupuesto' }).click();
  await detail.locator('.quote-internal details summary').first().click();
  assert.match(await detail.locator('.quote-internal details li').first().textContent(), /2 ud.*3 ud/);

});

test('loads feature files and opens the agenda without a connection', async (t) => {
  const { page, url } = await openApp(t, { serviceWorkers: 'allow' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.context().setOffline(true);
  await page.reload();
  await page.locator('button.nav-item[data-view="agenda"]').click();
  await page.getByRole('heading', { name: 'Agenda', exact: true }).waitFor();
  assert.deepEqual(errors, []);
});

test('shows only sent quotes with a follow-up due in the dashboard', async (t) => {
  const { page, url } = await openApp(t);
  await page.addInitScript(() => {
    localStorage.setItem('gestion_clientes_data_v1', JSON.stringify({
      version: 1,
      company: {}, leads: [], clients: [], works: [], tasks: [], invoices: [],
      quotes: [
        { id: 'sent', title: 'Propuesta enviada', status: 'Enviada', followUpDate: '2000-01-01' },
        { id: 'accepted', title: 'Propuesta aceptada', status: 'Aceptada', followUpDate: '2000-01-01' },
        { id: 'future', title: 'Seguimiento futuro', status: 'Enviada', followUpDate: '2999-01-01' }
      ]
    }));
  });
  await page.goto(url);
  const attention = page.locator('.attention-list');
  const sent = attention.getByRole('button', { name: /Propuesta enviada/ });
  await sent.getByText('Seguimiento de presupuesto atrasado', { exact: false }).waitFor();
  assert.equal(await attention.getByText('Propuesta aceptada').count(), 0);
  assert.equal(await attention.getByText('Seguimiento futuro').count(), 0);
  await sent.click();
  await page.getByRole('dialog').getByText('Próxima gestión', { exact: true }).waitFor();
});

test('prepares an editable WhatsApp lead with detected data and follow-up questions', async (t) => {
  const { page, url } = await openApp(t);
  await page.goto(url);
  await page.locator('button.nav-item[data-view="inbox"]').click();
  await page.locator('#whatsapp-import-text').fill('María Pérez\n+34 600 123 456\nQuiero presupuesto para 8 paneles solares en Arucas');
  await page.locator('#whatsapp-import button[type="submit"]').click();
  const form = page.locator('#entity-form');
  assert.equal(await form.locator('[name="name"]').inputValue(), 'María Pérez');
  assert.equal(await form.locator('[name="phone"]').inputValue(), '+34600123456');
  assert.match(await form.locator('[name="concern"]').inputValue(), /8 paneles/);
  await page.getByText('Copiar preguntas para el cliente').waitFor();
  await page.getByText('Para dimensionarla, ¿puedes enviar una factura de luz reciente o el consumo mensual aproximado?', { exact: false }).waitFor();
});

test('adds an imported WhatsApp chat to an existing client and fills only missing fields', async t => {
  const { page, url } = await openApp(t);
  await page.addInitScript(() => localStorage.setItem('gestion_clientes_data_v1', JSON.stringify({
    version: 1, company: {}, leads: [],
    clients: [{ id: 'client-wa', company: 'María Pérez Solar', name: 'María Pérez', phone: '600 123 456', email: '', address: '', concern: '', activityLog: [] }],
    works: [], tasks: [], quotes: [], invoices: []
  })));
  await page.goto(url);
  await page.waitForFunction(() => typeof window.__gcReceiveWhatsAppShare === 'function');
  await page.locator('button.nav-item[data-view="clients"]').click();
  await page.locator('#view-root').getByText('María Pérez Solar', { exact: true }).waitFor();
  await page.locator('button.nav-item[data-view="inbox"]').click();
  const accepted = await page.evaluate(() => {
    const text = 'María Pérez\nTeléfono: +34 600 123 456\nCorreo: maria@example.com\nDirección: Calle Mayor 14\nQuiero presupuesto para 8 paneles solares';
    return window.__gcReceiveWhatsAppShare(btoa(unescape(encodeURIComponent(text))));
  });
  assert.equal(accepted, true);
  await page.locator('#detail-title').getByText('María Pérez', { exact: true }).waitFor();
  await page.locator('.activity-panel').getByText('Quiero presupuesto para 8 paneles solares', { exact: false }).waitFor();
  let client = await page.evaluate(() => JSON.parse(localStorage.getItem('gestion_clientes_data_v1')).clients[0]);
  assert.equal(client.email, 'maria@example.com');
  assert.equal(client.address, 'Calle Mayor 14');
  assert.match(client.concern, /8 paneles solares/);
  assert.equal(client.activityLog.filter(activity => activity.kind === 'WhatsApp').length, 1);

  await page.evaluate(() => {
    const text = 'María Pérez\nTeléfono: +34 600 123 456\nCorreo: maria@example.com\nDirección: Calle Mayor 14\nQuiero presupuesto para 8 paneles solares';
    window.__gcReceiveWhatsAppShare(btoa(unescape(encodeURIComponent(text))));
  });
  client = await page.evaluate(() => JSON.parse(localStorage.getItem('gestion_clientes_data_v1')).clients[0]);
  assert.equal(client.activityLog.filter(activity => activity.kind === 'WhatsApp').length, 1);
});

test('shows real work count on the dashboard and includes finished works', async (t) => {
  const { page, url } = await openApp(t);
  await page.addInitScript(() => localStorage.setItem('gestion_clientes_data_v1', JSON.stringify({
    version: 1, company: {}, leads: [], clients: [],
    works: [
      { id: 'w1', name: 'Acabada 1', status: 'Terminada' },
      { id: 'w2', name: 'Acabada 2', status: 'Entregada' },
      { id: 'w3', name: 'En proceso 1', status: 'En curso' },
      { id: 'w4', name: 'En proceso 2', status: 'En curso' }
    ],
    tasks: [], quotes: [], invoices: []
  })));
  await page.goto(url);
  const progress = page.locator('.cmd-work-progress');
  assert.equal(await progress.locator('.work-progress-dot.is-filled').count(), 4);
  assert.match(await progress.getAttribute('aria-label'), /4 obras registradas; 4 de 12 puntos completados/);
});

test('creates the first converted work with the client name and no new-work prefix', async (t) => {
  const { page, url } = await openApp(t);
  await page.addInitScript(() => localStorage.setItem('gestion_clientes_data_v1', JSON.stringify({
    version: 1, company: {},
    leads: [{ id: 'lead-convert', name: 'Ana Cliente', company: '', stage: 'Propuesta enviada', phone: '600123456' }],
    clients: [], works: [], tasks: [], quotes: [], invoices: []
  })));
  await page.goto(url);
  await page.locator('button.nav-item[data-view="leads"]').click();
  await page.locator('[data-list-key="leads"][data-view-mode="list"]').click();
  await page.locator('[data-action="convert-lead"][data-id="lead-convert"]').first().click();
  await page.getByText('Crear cliente y primera obra', { exact: true }).click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('gestion_clientes_data_v1')).works.length === 1);
  const workName = await page.evaluate(() => JSON.parse(localStorage.getItem('gestion_clientes_data_v1')).works[0].name);
  assert.equal(workName, 'Ana Cliente');
});

const chatData = {
  version: 1, company: { owner: 'Marina' }, works: [], tasks: [], quotes: [], invoices: [],
  leads: [{ id: 'l1', name: 'Ana Pérez', stage: 'Nuevo', phone: '600123456' }],
  clients: [{ id: 'c1', name: 'Carmen Ruiz', phone: '600222333' }, { id: 'c2', name: 'Sin Teléfono' }],
  inbox: [{ id: 'm1', type: 'lead', contactId: 'l1', text: 'Quiero precio', draft: false, createdAt: '2026-01-02T10:00:00.000Z', updatedAt: '2026-01-02T10:00:00.000Z' }]
};
const openChatApp = async (t) => {
  const { page, url } = await openApp(t, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.addInitScript(data => {
    const key = 'gestion_clientes_data_v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
  }, chatData);
  await page.goto(url);
  return { page, inbox: () => page.evaluate(() => JSON.parse(localStorage.getItem('gestion_clientes_data_v1')).inbox) };
};

test('answers a customer from the chat and remembers the sent message after reloading', async (t) => {
  const { page, inbox } = await openChatApp(t);
  const tab = page.locator('.bottom-nav [data-view="inbox"]');
  assert.equal(await page.locator('#inbox-count-tab').textContent(), '1');
  await tab.click();
  await page.locator('.inbox-row').filter({ hasText: 'Ana Pérez' }).click();
  await page.getByRole('button', { name: 'Concertar visita' }).click();
  const composer = page.getByLabel('Escribe un mensaje');
  assert.match(await composer.inputValue(), /^Hola Ana\./);
  const link = await page.getByRole('link', { name: 'Enviar por WhatsApp' }).elementHandle();
  await link.evaluate(element => element.addEventListener('click', event => event.preventDefault(), { once: true }));
  await link.click();
  assert.match(await link.getAttribute('href'), /^https:\/\/wa\.me\/34600123456\?text=Hola/);
  await page.getByText('¿Lo has enviado?', { exact: false }).waitFor();
  assert.equal(await composer.inputValue(), '');
  assert.equal(await page.locator('#inbox-count-tab').textContent(), '1');
  await page.getByRole('button', { name: 'Sí, enviado' }).click();
  await page.locator('.inbox-message.is-sent').waitFor();
  assert.equal(await page.locator('#inbox-count-tab').textContent(), '');
  await page.reload();
  await tab.click();
  await page.locator('.inbox-row').filter({ hasText: 'Ana Pérez' }).click();
  assert.equal(await page.locator('.inbox-message.is-sent').count(), 1);
  assert.equal(await page.locator('.inbox-message.is-draft').count(), 0);
  assert.equal((await inbox()).length, 2);
});

test('opens a chat from the client list, keeps unsent text and discards drafts', async (t) => {
  const { page, inbox } = await openChatApp(t);
  page.on('dialog', dialog => dialog.accept());
  await page.locator('.bottom-nav [data-view="clients"]').click();
  assert.equal(await page.getByRole('button', { name: 'Escribir', exact: true }).count(), 1);
  await page.getByRole('button', { name: 'Escribir', exact: true }).click();
  const composer = page.getByLabel('Escribe un mensaje');
  await composer.fill('Mañana a las diez');
  await page.getByRole('button', { name: 'Volver a las conversaciones' }).click();
  await page.locator('.bottom-nav [data-view="clients"]').click();
  await page.getByRole('button', { name: 'Escribir', exact: true }).click();
  await page.waitForFunction(() => document.getElementById('inbox-text').value === 'Mañana a las diez');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await page.locator('.inbox-message.is-draft').waitFor();
  await page.getByRole('button', { name: 'Descartar' }).click();
  await page.locator('.inbox-message.is-draft').waitFor({ state: 'detached' });
  assert.equal((await inbox()).length, 1);
  await composer.fill('¿Venís hoy?');
  await page.getByRole('button', { name: 'Anotar como recibido' }).click();
  await page.locator('.inbox-message.is-received').waitFor();
  assert.equal(await page.locator('#inbox-count-tab').textContent(), '2');
});

test('keeps the phone screens inside the viewport', async (t) => {
  const { page } = await openChatApp(t);
  for (const view of ['dashboard', 'cola', 'agenda', 'leads', 'clients', 'inbox', 'works', 'finance', 'settings']) {
    await page.locator('.nav-item[data-view="' + view + '"]').evaluate(button => button.click());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, view);
  }
  await page.locator('.bottom-nav').getByRole('button', { name: 'Más' }).click();
  await page.locator('.sidebar.open button.nav-item[data-view="agenda"]').click();
  await page.getByRole('heading', { name: 'Agenda', exact: true }).waitFor();
});

test('receives WhatsApp notifications on Android and answers from the chat', async t => {
  const { page, url } = await openApp(t, { viewport: { width: 390, height: 844 } });
  await page.addInitScript(() => {
    const time = Date.now() - 60000;
    window.testWaiting = [
      { id: 'wa-1', chat: 'c1', text: 'Hola, ¿cuándo venís?', time, name: 'Ana López', phone: '' },
      { id: 'wa-2', chat: 'c2', text: '<b>Quiero placas</b>', time, name: '', phone: '+34 611 222 333' }
    ];
    window.testCanReply = ['c1', 'c2'];
    window.testReplies = [];
    window.testResult = true;
    window.AndroidBridge = {
      getNotificationState: () => 'Sin activar',
      getWhatsAppMessages: () => JSON.stringify(window.testWaiting),
      getWhatsAppState: () => JSON.stringify({ allowed: true, canReply: window.testCanReply }),
      removeWhatsAppMessages: ids => { window.testWaiting = window.testWaiting.filter(row => !JSON.parse(ids).includes(row.id)); return true; },
      replyWhatsApp: (chat, text, id) => { window.testReplies.push([chat, text]); setTimeout(() => window.__gcWhatsAppReply(id, window.testResult), 0); }
    };
    if (!localStorage.getItem('gestion_clientes_data_v1')) localStorage.setItem('gestion_clientes_data_v1', JSON.stringify({
      version: 1, company: { name: 'Prueba' }, clients: [{ id: 'ana', name: 'Ana López', phone: '600111222' }],
      leads: [], works: [], tasks: [], quotes: [], invoices: [], payments: [], expenses: [], events: [], documents: [], team: [], inbox: []
    }));
  });
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('gestion_clientes_data_v1')).inbox);
  await page.goto(url);
  await page.evaluate(() => window.__gcWhatsAppRefresh());
  assert.deepEqual((await stored()).map(row => [row.id, row.contactId, row.whatsappChat]), [['wa-1', 'ana', 'c1']]);
  assert.deepEqual(await page.evaluate(() => window.testWaiting.map(row => row.id)), ['wa-2']);

  await page.evaluate(() => { location.hash = ''; document.querySelector('[data-view="inbox"]').click(); });
  const unknown = page.locator('.inbox-unknown');
  await unknown.getByText('<b>Quiero placas</b>').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: process.env.TEST_SHOT || '/dev/null', type: 'png' });

  await page.locator('.inbox-row', { hasText: 'Ana López' }).click();
  await page.fill('#inbox-text', 'Mañana a las 9');
  // Llega otro mensaje mientras se escribe: no se pierde el texto ni el teclado.
  await page.evaluate(() => { window.testWaiting.push({ id: 'wa-3', chat: 'c1', text: 'Estoy en casa', time: Date.now(), name: 'Ana', phone: '' }); window.__gcWhatsAppRefresh(); });
  await page.locator('.inbox-message', { hasText: 'Estoy en casa' }).waitFor();
  assert.equal(await page.inputValue('#inbox-text'), 'Mañana a las 9');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'inbox-text');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await page.locator('.inbox-message.is-sent', { hasText: 'Mañana a las 9' }).waitFor();
  assert.deepEqual(await page.evaluate(() => window.testReplies), [['c1', 'Mañana a las 9']]);

  // Si el aviso ha desaparecido, el texto queda como borrador y no como enviado.
  await page.evaluate(() => { window.testResult = false; });
  await page.fill('#inbox-text', 'Otra cosa');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await page.getByText('Ese aviso ya no está en el móvil', { exact: false }).waitFor();
  assert.equal((await stored()).find(row => row.text === 'Otra cosa').draft, true);
  await page.evaluate(() => { window.testCanReply = []; document.activeElement.blur(); window.__gcWhatsAppRefresh(); });
  await page.getByRole('link', { name: 'Enviar por WhatsApp' }).waitFor();

  await page.click('.inbox-back');
  await unknown.getByRole('button', { name: 'Crear lead' }).click();
  assert.equal(await page.inputValue('#entity-form [name="phone"]'), '+34 611 222 333');
  await page.fill('#entity-form [name="name"]', 'Luis');
  await page.locator('#entity-form button[type="submit"]').click();
  await page.waitForFunction(() => !window.testWaiting.length);
  assert.equal((await stored()).filter(row => row.type === 'lead' && row.text === '<b>Quiero placas</b>').length, 1);
});
