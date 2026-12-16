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
