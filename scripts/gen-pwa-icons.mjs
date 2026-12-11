// Jednorazowo renderuje assets/pwa/icon.svg do PNG ikon PWA (public/icons).
// Wymaga Playwright (np. `npx playwright install chromium`); ścieżkę do
// modułu można podać w PLAYWRIGHT_MODULE.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mod = process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright';
const { chromium } = await import(mod);
const svg = readFileSync(join(root, 'assets/pwa/icon.svg'), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const size of [180, 192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: join(root, `public/icons/icon-${size}.png`) });
}
await browser.close();
console.log('[gen-pwa-icons] public/icons gotowe');
