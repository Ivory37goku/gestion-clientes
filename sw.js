'use strict';

const CACHE = 'gestion-clientes-v68';
const ASSETS = [
  './',
  './index.html',
  './core.js?v=1.0.57-sync',
  './delivery.js?v=1.0.57',
  './vendor/pdf-lib.min.js',
  './cliente.html',
  './privacidad-whatsapp.html',
  './styles.css?v=1.0.57',
  './modules/agenda.js?v=1.0.57',
  './modules/apariencia.js?v=1.0.57',
  './modules/asistente.js?v=1.0.57',
  './modules/clientes-obras.js?v=1.0.57',
  './modules/contactos.js?v=1.0.57',
  './modules/documentos.js?v=1.0.57',
  './modules/documentos-cliente.js?v=1.0.57',
  './modules/entregas.js?v=1.0.57',
  './modules/facturas.js?v=1.0.57',
  './modules/nube.js?v=1.0.57',
  './modules/presupuestos.js?v=1.0.58',
  './modules/ubicaciones.js?v=1.0.57',
  './app.js?v=1.0.57-sync',
  './manifest.json',
  './supabase-config.js',
  './d1-client.js',
  './vendor/supabase.js',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './brand-icon.svg'
];
const ASSET_URLS = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('gestion-clientes-') && key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const inApp = url.pathname.startsWith(new URL(self.registration.scope).pathname);
  if (!inApp && !ASSET_URLS.has(url.href)) return;

  if (request.mode === 'navigate' && inApp) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(request, { cache: 'no-cache' });
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (_) {
        return (await cache.match(request)) || (await cache.match(new URL('./index.html', self.registration.scope).href));
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok) await cache.put(request, response.clone());
    return response;
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL('./?recordatorios=1', self.registration.scope).href));
});
