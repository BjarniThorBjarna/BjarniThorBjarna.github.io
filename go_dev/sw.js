// Lets the app start without a connection: every file the app loads is kept, and used when the network is down.
// Network first, so online users always get the newest build; the kept copy is only the fallback.
// Sign-in (login.microsoftonline.com) and BC data never go through here; the app keeps its data itself.
const CACHE = 'rdn-go-v1';

// Flutter's engine (CanvasKit) and fallback fonts come from Google's CDN unless built with --no-web-resources-cdn.
const CACHED_HOSTS = ['www.gstatic.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  // The start page, so a first visit already leaves something to open offline.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['./', 'index.html'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const ownFile = url.origin === self.location.origin;
  if (!ownFile && !CACHED_HOSTS.includes(url.hostname)) return;
  // Back from Microsoft's sign-in (?code=...): always the network, never a kept page.
  if (ownFile && url.searchParams.has('code')) return;

  // The engine's files on Google's CDN never change at a given address (the address has the engine version), so the
  // kept copy is used straight away: a restart no longer downloads several MB before the app appears.
  if (!ownFile) {
    event.respondWith(
      caches.match(request).then(
        (kept) =>
          kept ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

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
        const kept = await caches.match(request, { ignoreSearch: true });
        if (kept) return kept;
        // Opening the app's address offline: the kept start page.
        if (request.mode === 'navigate') return (await caches.match('index.html')) || Response.error();
        return Response.error();
      }),
  );
});
