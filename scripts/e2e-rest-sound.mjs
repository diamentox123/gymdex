// E2E (Playwright, 390 px): przerwa 3 s → spy na AudioContext widzi oscylatory,
// piknięcia 3-2-1 po włączeniu, timer mruga. Wymaga `npm run build:pages` (dist/).
// Użycie: PLAYWRIGHT_MODULE=<ścieżka do playwright/index.mjs> node scripts/e2e-rest-sound.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright'
);
const dist = path.resolve('dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/gymdex/, '') || '/';
  let f = path.join(dist, p);
  if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, '404.html');
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/gymdex/`;

const browser = await chromium.launch();
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${extra}`);
  if (!ok) failed++;
};

async function run(countdown) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(
    ({ countdown }) => {
      window.__osc = [];
      window.__resumed = 0;
      const proto = AudioContext.prototype;
      const co = proto.createOscillator;
      proto.createOscillator = function () {
        const o = co.call(this);
        const fs = o.start.bind(o);
        o.start = (...a) => (window.__osc.push(o.frequency.value), fs(...a));
        return o;
      };
      const rs = proto.resume;
      proto.resume = function () {
        window.__resumed++;
        return rs.call(this);
      };
      const now = Date.now();
      localStorage.setItem(
        'panda-workout-draft',
        JSON.stringify({
          state: {
            active: true, name: 'E2E', notes: '', startedAt: now - 60000, routineId: null, exercises: [],
            rest: { active: true, endsAt: now + 3500, total: 3, exerciseId: null },
          },
          version: 1,
        }),
      );
      localStorage.setItem('panda-sound-prefs', JSON.stringify({ state: { countdownBeeps: countdown, volume: 0.5 }, version: 1 }));
    },
    { countdown },
  );
  await page.goto(base + 'workout/active');
  await page.getByTestId('rest-timer').waitFor({ timeout: 20000 });
  await page.mouse.click(10, 300); // pierwszy dotyk odblokowuje AudioContext
  await page.waitForTimeout(5500);
  const osc = await page.evaluate(() => window.__osc);
  const resumed = await page.evaluate(() => window.__resumed);
  await ctx.close();
  return { osc, resumed, errors };
}

const off = await run(false);
check('koniec przerwy: 2 oscylatory (880+1320 Hz), bez piknięć', off.osc.filter((f) => f > 800).length >= 2 && !off.osc.some((f) => Math.round(f) === 660), JSON.stringify(off.osc));
check('brak błędów w konsoli', off.errors.length === 0, off.errors.join(' | '));

const on = await run(true);
check('3-2-1 włączone: piknięcia 660 Hz + sygnał końca', on.osc.filter((f) => Math.round(f) === 660).length >= 1 && on.osc.some((f) => f > 800), JSON.stringify(on.osc));
check('brak błędów w konsoli (3-2-1)', on.errors.length === 0, on.errors.join(' | '));

await browser.close();
server.close();
process.exit(failed ? 1 : 0);
