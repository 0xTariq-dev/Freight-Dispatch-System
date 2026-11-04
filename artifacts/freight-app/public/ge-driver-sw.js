const CACHE_NAME = 'ge-driver-shell-v2';
const APP_BASE = new URL(self.registration.scope).pathname.replace(/\/$/, '');
const appPath = (path) => `${APP_BASE}/${path}`.replace(/\/+/g, '/');
const APP_SHELL = [
  appPath('driver'),
  appPath('ge-driver.webmanifest'),
  appPath('ge-driver-icon-192.png'),
  appPath('ge-driver-icon-512.png'),
];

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
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          await caches.open(CACHE_NAME).then((cache) => cache.put(appPath('driver'), response.clone()));
        }
        return response;
      } catch {
        return (await caches.match(appPath('driver'))) || (await caches.match(appPath('')));
      }
    })());
    return;
  }
  if (/\.(js|css|svg|png|woff2?)$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) {
        await caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
      }
      return response;
    })());
  }
});
