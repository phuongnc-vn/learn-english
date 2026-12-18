/* Service worker: precache app shell + all lesson files listed in content/index.json.
 * VERSION is rewritten by tools/build_content.py on every content build. */
const VERSION = '2026-12-18-4c83c3dc';
const CACHE = 'epm-' + VERSION;
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.json', 'icon.svg', 'content/index.json'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    try {
      const idx = await (await fetch('content/index.json', { cache: 'no-cache' })).json();
      const files = [];
      for (const ph of idx.phases) if (ph.ready) for (const tp of ph.topics) for (const l of tp.lessons) files.push('content/' + l.id + '.json');
      await cache.addAll(files);
    } catch (e) { /* lessons will be cached on first open */ }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    self.clients.claim();
  })());
});

// Network first for index.json (so new content shows up), cache first for everything else.
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('content/index.json')) {
    event.respondWith(fetch(event.request).then(r => {
      const copy = r.clone(); caches.open(CACHE).then(c => c.put(event.request, copy)); return r;
    }).catch(() => caches.match(event.request)));
    return;
  }
  event.respondWith(caches.match(event.request).then(hit => hit || fetch(event.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(event.request, copy)); }
    return r;
  })));
});
