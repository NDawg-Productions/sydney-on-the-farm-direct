/* Service worker: app shell cache-first, products.json network-first, offline page fallback. */
const VERSION = 'sotf-direct-v4';
const SHELL = [
  './', 'index.html', 'offline.html', 'manifest.webmanifest', 'favicon.ico',
  'css/app.css', 'js/app.js', 'js/api.js', 'js/store.js', 'js/config.js',
  'img/badge-clean.svg', 'img/badge-hero.webp', 'img/cookie-swirl.webp', 'img/pop-hand.webp', 'img/pops-rows.webp', 'img/pops-tray.webp',
  'img/cookie-swirl-sm.webp', 'img/pop-hand-sm.webp', 'img/pops-rows-sm.webp', 'img/pops-tray-sm.webp',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/icon-32.png',
  'fonts/Fraunces-SoftSemiBold.woff2', 'fonts/NunitoSans-Regular.woff2', 'fonts/NunitoSans-SemiBold.woff2', 'fonts/NunitoSans-Bold.woff2', 'fonts/NunitoSans-ExtraBold.woff2', 'fonts/Caveat-SemiBold.woff2',
  'data/products.json'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // API calls (Apps Script) go straight to the network

  if (url.pathname.endsWith('/data/products.json') || url.pathname.endsWith('/js/config.js')) {   // network-first (menu + settings)
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return r; })
      .catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  if (req.mode === 'navigate') {                                // network-first for pages, then cached shell, then offline page
    const isShell = url.pathname === new URL('./', self.registration.scope).pathname || url.pathname.endsWith('/index.html');
    e.respondWith(fetch(req).catch(async () => (await caches.match(req, { ignoreSearch: true })) ||
      (isShell && await caches.match('index.html')) || caches.match('offline.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {   // cache-first for the shell, fill on demand
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return r;
  }).catch(() => req.destination === 'document' ? caches.match('offline.html') : Response.error())));
});
