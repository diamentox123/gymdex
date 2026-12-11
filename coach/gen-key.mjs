// Nowy klucz urządzenia: 28 znaków Crockford base32 (140 bitów, ≥ 130 z D-005) w 7 grupach po 4.
// Klucz trafia tylko na ekran (raz); do %USERPROFILE%\.panda-coach\.env zapisuje się wyłącznie jego SHA-256.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { dataPaths, normalizeKey, sha256Hex } from './lib.mjs';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const DEFAULTS = ['PANDA_COACH_PORT=4780', 'PANDA_COACH_ORIGIN=https://diamentox123.github.io', '# PANDA_COACH_TS_LOGIN=twoj-login@example.com'];

const chars = Array.from({ length: 28 }, () => ALPHABET[crypto.randomInt(32)]).join('');
const key = chars.match(/.{4}/g).join('-');
const line = `PANDA_COACH_KEY_SHA256=${sha256Hex(normalizeKey(key))}`;

const paths = dataPaths();
fs.mkdirSync(paths.dir, { recursive: true });
let lines = [];
try {
  lines = fs.readFileSync(paths.env, 'utf8').split(/\r?\n/).filter((l) => l.trim() !== '');
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
  lines = DEFAULTS;
}
lines = [line, ...lines.filter((l) => !l.startsWith('PANDA_COACH_KEY_SHA256='))];
fs.writeFileSync(paths.env, lines.join('\n') + '\n');

if (process.argv.includes('--key-only')) {
  // Dla owner-setup.ps1: sam klucz na stdout, skrypt pokazuje go dużą czcionką.
  console.log(key);
  process.exit(0);
}
console.log(`Klucz urządzenia (wpisz w PWA: Profil → Trener na żywo; nie zostanie pokazany ponownie):\n\n  ${key}\n`);
console.log(`Zapisano tylko jego SHA-256 w ${paths.env}. Zrestartuj odbiornik.`);
