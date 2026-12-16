'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadModule() {
  const context = { window: { GestionClientesModules: Object.create(null) }, navigator: {}, sessionStorage: { getItem: () => null }, document: { getElementById: () => null } };
  vm.runInNewContext(fs.readFileSync(new URL('../modules/contactos.js', import.meta.url), 'utf8'), context);
  return context.window.GestionClientesModules.contactos({ TITLES: {}, data: { leads: [], clients: [], inbox: [], company: {} }, esc: String, toast() {}, setView() {}, openForm() {} });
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
