// Po `expo export -p web`: zamienia dist/ w PWA działające offline.
// - wstrzykuje do index.html manifest, ikony i meta iOS, rejestrację SW,
// - generuje dist/sw.js z listą plików do precache i wersją (hash treści),
// - 404.html (fallback SPA na GitHub Pages) i .nojekyll (katalog _expo).
// Adres bazowy z env PWA_BASE_URL (np. „/gymdex”), domyślnie korzeń.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const base = (process.env.PWA_BASE_URL ?? '').replace(/\/$/, '');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// 1. index.html
const indexPath = join(dist, 'index.html');
let html = readFileSync(indexPath, 'utf8');
if (!html.includes('rel="manifest"')) {
  const head = [
    `<link rel="manifest" href="${base}/manifest.webmanifest">`,
    `<link rel="apple-touch-icon" href="${base}/icons/icon-180.png">`,
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
    '<meta name="apple-mobile-web-app-title" content="Panda">',
    '<meta name="format-detection" content="telephone=no">',
    // Pełny ekran w trybie standalone na iOS: tło motywu wszędzie, wysokość 100dvh zamiast
    // 100% (z black-translucent „100%” bywa krótsze o pasek statusu → czarny pas pod zakładkami).
    '<style>html,body{background:#0B0C0F;overscroll-behavior:none}' +
      '@supports (height:100dvh){html,body,#root{height:var(--app-h,100dvh)}}</style>',
    // iOS standalone, okno na całą szerokość ekranu = cały ekran: wysokość z screen,
    // bo innerHeight/100% potrafią pominąć pasek statusu. iPad w podziale ekranu → innerHeight.
    `<script>(function(){var d=document.documentElement;if(!(navigator.standalone||matchMedia('(display-mode: standalone)').matches))return;` +
      `function f(){var w=innerWidth,s=screen,h=w===s.width?s.height:w===s.height?s.width:innerHeight;` +
      `d.style.setProperty('--app-h',Math.max(h,innerHeight)+'px')}f();addEventListener('resize',f)})()</script>`,
  ].join('\n    ');
  // Aktualizacja na iOS standalone: sw.js zawsze z sieci (updateViaCache 'none'), update() przy
  // starcie i przy powrocie do aplikacji, a po przejęciu przez nowy SW jednorazowy reload
  // (szkic treningu jest w zustand persist, D-002 — nic nie ginie). W trakcie treningu
  // (szkic panda-workout-draft z active) reload czeka, aż trening się skończy — co 3 s
  // sprawdza szkic; zamknięcie aplikacji wcześniej = nowa wersja przy zimnym starcie.
  const register = `<script>
    if ('serviceWorker' in navigator) {
      var sw = navigator.serviceWorker, hadController = !!sw.controller, reloaded = false;
      var workoutActive = function () {
        try {
          var d = JSON.parse(localStorage.getItem('panda-workout-draft') || 'null');
          return !!(d && d.state && d.state.active);
        } catch (e) { return false; }
      };
      sw.addEventListener('controllerchange', function () {
        if (!hadController || reloaded) { hadController = true; return; }
        reloaded = true;
        if (!workoutActive()) { location.reload(); return; }
        var wait = setInterval(function () {
          if (!workoutActive()) { clearInterval(wait); location.reload(); }
        }, 3000);
      });
      sw.register('${base}/sw.js', { scope: '${base}/', updateViaCache: 'none' }).then(function (reg) {
        function check() { reg.update().catch(function () {}); }
        check();
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') check();
        });
        addEventListener('pageshow', function (e) { if (e.persisted) check(); });
      }).catch(function (e) {
        console.warn('[pwa] rejestracja service workera nie powiodła się', e);
      });
    }
  </script>`;
  html = html
    .replace('<html lang="en">', '<html lang="pl">')
    .replace(
      /<meta name="viewport"[^>]*>/,
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />'
    )
    .replace('</head>', `    ${head}\n  </head>`)
    .replace('</body>', `  ${register}\n</body>`);
}
writeFileSync(join(dist, '.nojekyll'), '');

// 2. sw.js — precache wszystkich plików z dist (oprócz samego SW i 404).
const files = walk(dist)
  .map((p) => relative(dist, p).split(sep).join('/'))
  .filter((f) => !['sw.js', '404.html', '.nojekyll', 'metadata.json'].includes(f))
  .sort();
// Wersja liczona z treści plików, gotowego index.html i szablonu SW (zmiana samej rejestracji
// też daje nową wersję); trafia do index.html jako <meta name="panda-version"> (stopka Profilu).
const template = readFileSync(join(root, 'scripts/sw-template.js'), 'utf8');
const hash = createHash('sha256').update(template).update(html);
for (const f of files) hash.update(f).update(f === 'index.html' ? '' : readFileSync(join(dist, f)));
const version = hash.digest('hex').slice(0, 12);
html = html.replace(/<meta name="panda-version"[^>]*>\n?\s*/, '').replace('</head>', `<meta name="panda-version" content="${version}">\n  </head>`);
writeFileSync(indexPath, html);
writeFileSync(join(dist, '404.html'), html);
const urls = files.map((f) => `${base}/${f}`);
const sw = template
  .replace('__VERSION__', version)
  .replace('__BASE__', JSON.stringify(base))
  .replace('__PRECACHE__', JSON.stringify(urls, null, 2));
writeFileSync(join(dist, 'sw.js'), sw);

const size = files.reduce((n, f) => n + statSync(join(dist, f)).size, 0);
console.log(`[pwa] base="${base || '/'}" wersja=${version} plików=${files.length} (${(size / 1024 / 1024).toFixed(1)} MB)`);
