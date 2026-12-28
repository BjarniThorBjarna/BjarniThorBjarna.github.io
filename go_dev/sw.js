// Lets the app start without a connection: every file the app loads is kept, and used when the network is down.
// Network first, so online users always get the newest build; the kept copy is only the fallback.
// Sign-in (login.microsoftonline.com) and BC data never go through here; the app keeps its data itself.
// Only the site's own files are kept: the app is built with --no-web-resources-cdn, so nothing comes from a CDN.

// The browser's caches belong to the whole site, not to the app's folder. The cache name has this app's own address
// (its scope: the site and the build's base href, one per customer build), so two apps on one site never use or
// delete each other's files.
const CACHE = 'rdn-go-v2:' + self.registration.scope;

self.addEventListener('install', (event) => {
  // The start page, so a first visit already leaves something to open offline.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['./', 'index.html'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Drops this app's older caches and the old site-wide one (rdn-go-v1, which may hold another app's files), never
  // another app's current cache.
  const old = (k) => k === 'rdn-go-v1' || (k !== CACHE && k.startsWith('rdn-go-') && k.endsWith(':' + self.registration.scope));
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter(old).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Only this app's files: not another site, and not another app's folder on this site.
  if (url.origin !== self.location.origin || !request.url.startsWith(self.registration.scope)) return;
  // Back from Microsoft's sign-in (?code=...): always the network, never a kept page.
  if (url.searchParams.has('code')) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE);
        const kept = await cache.match(request, { ignoreSearch: true });
        if (kept) return kept;
        // Opening the app's address offline: the kept start page.
        if (request.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
        return Response.error();
      }),
  );
});
