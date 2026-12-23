'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('GitHub Pages CSP permits the configured Cloudflare Worker origin', () => {
  const config = fs.readFileSync(path.join(__dirname, '../cloud-config.js'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  const workerUrl = config.match(/syncWorkerUrl:\s*'([^']+)'/)[1];
  const workerOrigin = new URL(workerUrl).origin;
  assert.ok(workflow.includes(workerOrigin), `Pages CSP must allow ${workerOrigin}`);
});

test('El paquete local protege los scripts y mantiene el Worker de sincronización', async () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(policy, /script-src 'self';/);
  // El conector de WhatsApp se configura en tiempo de ejecución con una dirección HTTPS.
  assert.match(policy, /connect-src 'self' blob: https:;/);
  const worker = (await import('../cloudflare/worker.mjs')).default;
  const result = await worker.fetch(new Request('https://example.org/no-route'), {});
  assert.match(result.headers.get('Content-Security-Policy'), /default-src 'none'/);
});
