// Kopiuje runtime sql.js (JS + WASM) do public/sqljs/, skąd wersja web
// ładuje go tagiem <script> (dist sql.js wymaga fs/path, Metro go nie zbundluje).
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'sql.js', 'dist');
const out = join(root, 'public', 'sqljs');
mkdirSync(out, { recursive: true });
for (const f of ['sql-wasm.js', 'sql-wasm.wasm']) copyFileSync(join(src, f), join(out, f));
console.log('[copy-sqljs] public/sqljs gotowe');
