const CACHE_NAME = 'ge-driver-shell-v1';
const APP_BASE = new URL(self.registration.scope).pathname.replace(/\/$/, '');
const appPath = (path) => `${APP_BASE}/${path}`.replace(/\/+/g, '/');
const APP_SHELL = [appPath('driver'), appPath('ge-driver.webmanifest'), appPath('ge-driver-icon.svg')];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('ge-driver-') && key !== CACHE_NAME).map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  if (request.mode === 'navigate' && url.pathname.startsWith(appPath('driver'))) {
    event.respondWith(fetch(request).then((response) => {
      const copy = response.clone();
      if (response.ok) void caches.open(CACHE_NAME).then((cache) => cache.put(appPath('driver'), copy));
      return response;
    }).catch(async () => (await caches.match(appPath('driver'))) || (await caches.match(appPath(''))));
    return;
  }
  if (/\.(js|css|svg|png|woff2?)$/i.test(url.pathname)) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) void caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
      return response;
    })));
  }
});
