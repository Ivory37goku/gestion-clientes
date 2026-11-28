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
