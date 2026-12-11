// `npm run build:web` — eksport web + postbuild PWA. Adres bazowy:
// `npm run build:web -- /panda-strength` albo env PWA_BASE_URL (domyślnie korzeń).
// Node zamiast skryptu powłoki, żeby Git Bash nie przerabiał „/panda-strength” na ścieżkę.
import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';

const base = process.argv[2] ?? process.env.PWA_BASE_URL ?? '';
const env = { ...process.env, PWA_BASE_URL: base };
rmSync('dist', { recursive: true, force: true });
execSync('node scripts/copy-sqljs.mjs', { stdio: 'inherit', env });
execSync('npx expo export -p web', { stdio: 'inherit', env });
execSync('node scripts/pwa-postbuild.mjs', { stdio: 'inherit', env });
