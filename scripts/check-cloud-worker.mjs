import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const config = await readFile(new URL('../cloud-config.js', import.meta.url), 'utf8');
const endpoint = config.match(/syncWorkerUrl:\s*'([^']+)'/)?.[1];
assert.ok(endpoint, 'Cloud sync Worker URL must be configured');

for (const origin of ['null', 'https://ivory37goku.github.io']) {
  const response = await fetch(endpoint, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type'
    }
  });
  assert.equal(response.status, 204, `Worker preflight must succeed for Origin ${origin}`);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.match(response.headers.get('access-control-allow-methods') || '', /POST/);
  const allowed = (response.headers.get('access-control-allow-headers') || '').toLowerCase();
  assert.ok(allowed.includes('authorization') && allowed.includes('content-type'));
}

console.log('Cloud sync Worker CORS preflight passed for desktop and GitHub Pages origins.');
