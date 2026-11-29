'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openApp } = require('./fixture.cjs');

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
  await page.getByText('Taller Ágil', { exact: true }).waitFor();
  await page.reload();
  await page.locator('button.nav-item[data-view="clients"]').click();
  const search = page.locator('#search-input');
  await search.fill('taller agil');
  await page.getByText('Taller Ágil', { exact: true }).waitFor();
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
