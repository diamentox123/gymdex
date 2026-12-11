/* Service worker Panda Strength (generowany przez scripts/pwa-postbuild.mjs).
 * Cache-first dla plików z hashem; nawigacje (index.html) network-first z cache:'no-store'
 * i limitem 3 s — nowa publikacja dociera od razu, a offline startuje index.html z cache.
 * Nowa wersja = nowy cache, stary jest kasowany. */
const VERSION = '3076614e5353';
const BASE = "/gymdex";
const CACHE = 'panda-' + VERSION;
const PRECACHE = [
  "/gymdex/_expo/static/js/web/entry-8279d9144868659bc965f551b254ce17.js",
  "/gymdex/assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf",
  "/gymdex/assets/node_modules/@react-navigation/elements/lib/module/assets/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png",
  "/gymdex/assets/node_modules/@react-navigation/elements/lib/module/assets/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png",
  "/gymdex/assets/node_modules/@react-navigation/elements/lib/module/assets/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png",
  "/gymdex/assets/node_modules/@react-navigation/elements/lib/module/assets/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png",
  "/gymdex/assets/node_modules/@react-navigation/elements/lib/module/assets/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png",
  "/gymdex/assets/node_modules/@react-navigation/elements/lib/module/assets/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png",
  "/gymdex/assets/node_modules/@react-navigation/elements/lib/module/assets/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png",
  "/gymdex/assets/node_modules/@react-navigation/elements/lib/module/assets/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png",
  "/gymdex/assets/node_modules/@react-navigation/elements/lib/module/assets/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png",
  "/gymdex/assets/node_modules/@react-navigation/elements/lib/module/assets/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png",
  "/gymdex/assets/node_modules/@react-navigation/elements/lib/module/assets/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png",
  "/gymdex/assets/node_modules/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png",
  "/gymdex/assets/node_modules/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png",
  "/gymdex/assets/node_modules/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png",
  "/gymdex/assets/node_modules/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png",
  "/gymdex/assets/node_modules/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png",
  "/gymdex/assets/node_modules/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png",
  "/gymdex/assets/node_modules/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png",
  "/gymdex/favicon.ico",
  "/gymdex/icons/icon-180.png",
  "/gymdex/icons/icon-192.png",
  "/gymdex/icons/icon-512.png",
  "/gymdex/index.html",
  "/gymdex/manifest.webmanifest",
  "/gymdex/sqljs/sql-wasm.js",
  "/gymdex/sqljs/sql-wasm.wasm"
];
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
