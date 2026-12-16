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

  // Exercise an actual API response without credentials or customer data. A 401
  // proves the Worker route and CORS are live; preflight alone does not.
  const actual = await fetch(endpoint, {
    headers: { Origin: origin, Authorization: 'Bearer invalid' },
    cache: 'no-store',
    redirect: 'error'
  });
  assert.equal(actual.status, 401, `Unauthenticated sync request must reach auth for Origin ${origin}`);
  assert.equal(actual.headers.get('access-control-allow-origin'), origin);
}

console.log('Cloud sync Worker preflight and unauthenticated API request passed for desktop and GitHub Pages origins.');
