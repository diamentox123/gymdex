/**
 * Baza na webie (PWA): SQLite skompilowany do WASM (sql.js) w pamięci,
 * z trwałym zapisem całego pliku bazy w IndexedDB (`./web/persistence`).
 *
 * Dlaczego nie expo-sqlite web: wymaga SharedArrayBuffer, czyli nagłówków
 * COOP/COEP, których GitHub Pages nie ustawia (obejście coi-serviceworker
 * przeładowuje stronę i bywa kruche w trybie „ekran początkowy” na iOS).
 * sql.js działa synchronicznie w głównym wątku bez tych wymagań, więc
 * reszta kodu (drizzle, repo-*, backup) zostaje bez zmian.
 *
 * sql.js ładujemy skryptem z `public/sqljs/` (kopiuje go scripts/copy-sqljs.mjs),
 * bo jego bundle UMD wymaga modułów Node (fs, path), których Metro nie ma.
 */
import type { SQLiteDatabase } from 'expo-sqlite';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { drizzle } from 'drizzle-orm/sql-js';
import type { Database, SqlJsStatic } from 'sql.js';

import * as schema from './schema';
import { bootstrapSchema } from './bootstrap';
import { wrapSqlJs } from './web/sqljs-adapter';
import { loadDbBytes, requestPersistentStorage, startAutoSave } from './web/persistence';

const BASE = process.env.EXPO_BASE_URL ?? '';
const SQLJS_DIR = `${BASE}/sqljs/`;

let _raw: Database | null = null;
let _adapter: ReturnType<typeof wrapSqlJs> | null = null;
let _db: ExpoSQLiteDatabase<typeof schema> | null = null;
let _init: Promise<void> | null = null;

type InitSqlJs = (cfg: { locateFile: (f: string) => string }) => Promise<SqlJsStatic>;
/** sql.js z tagu <script> rejestruje globalne `initSqlJs`. */
const globalInit = (): InitSqlJs | undefined => (globalThis as { initSqlJs?: InitSqlJs }).initSqlJs;

function loadSqlJsScript(): Promise<void> {
  if (globalInit()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${SQLJS_DIR}sql-wasm.js`;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Nie udało się wczytać silnika bazy (sql.js).'));
    document.head.appendChild(s);
  });
}

async function open(): Promise<void> {
  await loadSqlJsScript();
  const SQL = await globalInit()!({ locateFile: (f) => SQLJS_DIR + f });
  const bytes = await loadDbBytes().catch((err) => {
    console.warn('[db] odczyt z IndexedDB nie powiódł się', err);
    return null;
  });
  _raw = bytes ? new SQL.Database(bytes) : new SQL.Database();
  _adapter = wrapSqlJs(_raw);
  bootstrapSchema(_adapter);
  // drizzle sql-js ma ten sam (synchroniczny) interfejs zapytań co expo-sqlite.
  _db = drizzle(_raw, { schema }) as unknown as ExpoSQLiteDatabase<typeof schema>;
  startAutoSave(_raw);
  void requestPersistentStorage();
}

/** Ładuje WASM i bazę z IndexedDB. Musi się zakończyć przed `getDb()`. */
export function initDb(): Promise<void> {
  _init ??= open();
  return _init;
}

export function getDb(): ExpoSQLiteDatabase<typeof schema> {
  if (!_db) throw new Error('Baza nie jest gotowa — najpierw initDb().');
  return _db;
}

export function getRawDb(): SQLiteDatabase {
  if (!_adapter) throw new Error('Baza nie jest gotowa — najpierw initDb().');
  return _adapter as unknown as SQLiteDatabase;
}

export function exerciseCount(): number {
  const r = getRawDb().getFirstSync<{ c: number }>('SELECT COUNT(*) AS c FROM exercises');
  return r?.c ?? 0;
}
