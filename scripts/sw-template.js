/* Service worker Panda Strength (generowany przez scripts/pwa-postbuild.mjs).
 * Cache-first dla plików z hashem; nawigacje (index.html) network-first z cache:'no-store'
 * i limitem 3 s — nowa publikacja dociera od razu, a offline startuje index.html z cache.
 * Nowa wersja = nowy cache, stary jest kasowany. */
const VERSION = '__VERSION__';
const BASE = __BASE__;
const CACHE = 'panda-' + VERSION;
const PRECACHE = __PRECACHE__;
const INDEX = BASE + '/index.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('panda-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // np. zdjęcia ćwiczeń z GitHuba — sieć

  if (req.mode === 'navigate') {
    const fromCache = () => caches.match(INDEX).then((c) => c || Response.error());
    const net = fetch(INDEX, { cache: 'no-store' }).then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(INDEX, copy));
      return res;
    });
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000));
    event.respondWith(Promise.race([net, timeout]).catch(fromCache));
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
    )
  );
});
