'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadModule(overrides = {}) {
  const state = { views: [], detail: null, form: null, toasts: [], nextId: 0 };
  const data = overrides.data || { leads: [], clients: [], inbox: [], company: {} };
  const app = {
    TITLES: {}, data, CORE: { fingerprint: value => JSON.stringify(value) },
    esc: value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]),
    toast: (message, kind) => state.toasts.push({ message, kind }),
    setView: view => state.views.push(view), openForm: (type, id, preset) => { state.form = { type, id, preset }; },
    renderDetail: (type, id) => { state.detail = { type, id }; },
    phoneDigits: value => { let digits = String(value || '').replace(/\D/g, ''); if (digits.length === 9) digits = '34' + digits; return digits; },
    normalizeSearchText: value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
    today: '2026-12-16', nowIso: () => '2026-12-16T12:30:00.000Z', uid: () => 'wa-' + (++state.nextId),
    commitChange: change => { change(); return true; },
    ...overrides.app
  };
  const modal = { innerHTML: '' };
  const document = { getElementById: id => id === 'modal-root' ? modal : null };
  const context = { window: { GestionClientesModules: Object.create(null) }, navigator: {}, sessionStorage: { getItem: () => null }, document };
  vm.runInNewContext(fs.readFileSync(new URL('../modules/contactos.js', import.meta.url), 'utf8'), context);
  return Object.assign(context.window.GestionClientesModules.contactos(app), { __app: app, __state: state, __modal: modal });
}

test('WhatsApp parser extracts contact fields and keeps the full message for review', () => {
  const { parseSharedLead } = loadModule();
  const parsed = parseSharedLead('María Pérez\nHola, quiero presupuesto para 8 paneles.\nTeléfono: +34 600 123 456\nCorreo: maria@example.com\nDirección: Calle Mayor 14');
  assert.equal(parsed.name, 'María Pérez');
  assert.equal(parsed.phone, '+34600123456');
  assert.equal(parsed.email, 'maria@example.com');
  assert.equal(parsed.address, 'Calle Mayor 14');
  assert.match(parsed.notes, /8 paneles/);
  assert.equal(parsed.source, 'WhatsApp');
});

test('WhatsApp parser avoids inventing a name when text is only a request', () => {
  const { parseSharedLead } = loadModule();
  const parsed = parseSharedLead('Hola, necesito presupuesto para placas\n600123456');
  assert.equal(parsed.name, '');
  assert.equal(parsed.phone, '600123456');
  assert.match(parsed.notes, /necesito presupuesto/);
});

test('WhatsApp export text detects a shared phone number and asks only for missing project details', () => {
  const { parseSharedLead } = loadModule();
  const parsed = parseSharedLead('María Pérez\n12/06/2026, 14:31 - +34 600 123 456: Quiero presupuesto para 8 paneles solares en Arucas');
  assert.equal(parsed.name, 'María Pérez');
  assert.equal(parsed.phone, '+34600123456');
  assert.match(parsed.concern, /8 paneles/);
  assert.equal(parsed.address, 'Arucas');
  assert.equal(parsed.whatsappIntake.missing.some(question => /municipio o direcci[oó]n/.test(question)), false);
  assert.ok(parsed.whatsappIntake.missing.some(question => /factura de luz/.test(question)));
  assert.match(parsed.whatsappIntake.questionsText, /factura de luz/);
});

test('importing a WhatsApp chat merges missing data into a matching client and does not duplicate its history', () => {
  const client = { id: 'client-1', company: 'María Pérez Solar', name: 'María Pérez', phone: '600 123 456', email: '', address: '', concern: '', notes: '', activityLog: [] };
  const importer = loadModule({ data: { leads: [], clients: [client], inbox: [], company: {} } });
  const chat = 'María Pérez\nTeléfono: +34 600 123 456\nCorreo: maria@example.com\nDirección: Calle Mayor 14\nQuiero presupuesto para 8 paneles solares';

  assert.equal(importer.receiveSharedText(chat), true);
  assert.equal(client.email, 'maria@example.com');
  assert.equal(client.address, 'Calle Mayor 14');
  assert.match(client.concern, /8 paneles solares/);
  assert.equal(client.activityLog.length, 1);
  assert.equal(client.activityLog[0].kind, 'WhatsApp');
  assert.equal(importer.__state.detail.type, 'client');
  assert.equal(importer.__state.detail.id, 'client-1');

  importer.receiveSharedText(chat);
  assert.equal(client.activityLog.length, 1);
  assert.match(importer.__state.toasts.at(-1).message, /ya estaba en el historial/);
});

test('ambiguous WhatsApp matches require choosing a ficha instead of silently creating another record', () => {
  const clients = [
    { id: 'client-1', company: 'María Solar Norte', name: 'María Pérez', phone: '600 123 456', activityLog: [] },
    { id: 'client-2', company: 'María Solar Sur', name: 'María Pérez', phone: '600 123 456', activityLog: [] }
  ];
  const importer = loadModule({ data: { leads: [], clients, inbox: [], company: {} } });
  importer.receiveSharedText('María Pérez\nTeléfono: +34 600 123 456\nQuiero presupuesto para placas');
  assert.match(importer.__modal.innerHTML, /¿A qué ficha añado este chat\?/);
  assert.equal(importer.__state.form, null);
  importer.handleContactosAction('whatsapp-import-match', { dataset: { type: 'client', id: 'client-2' } });
  assert.equal(clients[0].activityLog.length, 0);
  assert.equal(clients[1].activityLog.length, 1);
  assert.equal(importer.__state.detail.id, 'client-2');
});
