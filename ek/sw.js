// Hækkaðu útgáfuna þegar appinu er breytt, þá sækir síminn nýju skrárnar.
const CACHE = 'ek-v4';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'font.woff2', 'serif.woff2', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'icons/pain-96.png', 'icons/meds-96.png', 'icons/sleep-96.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // Önnur öpp á sama github.io léni deila cache, svo aðeins ek- er hreinsað.
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('ek-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = e.request.mode === 'navigate'
      ? await c.match('index.html')
      : await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    // Annað app á sama léni gæti hafa hreinsað cache: sækja aftur og geyma.
    const res = await fetch(e.request);
    if (res.ok) await c.put(e.request.mode === 'navigate' ? 'index.html' : e.request.url.split('?')[0], res.clone());
    return res;
  }));
});
