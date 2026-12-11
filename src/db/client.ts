/**
 * Inicjalizacja bazy SQLite + Drizzle (natywnie: expo-sqlite). Tworzy tabele
 * (idempotentnie), seeduje ćwiczenia i domyślne ustawienia przy pierwszym
 * uruchomieniu — wspólny bootstrap w `./bootstrap` (używa go też web).
 *
 * Świadomie używamy ręcznego DDL (`CREATE TABLE IF NOT EXISTS`) zamiast
 * generowanych migracji drizzle-kit — w Expo Go to najpewniejsza droga,
 * bez zależności od bundlowania plików .sql.
 *
 * Web ma własną implementację: `client.web.ts` (sql.js + IndexedDB).
 */
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';

import * as schema from './schema';
import { bootstrapSchema } from './bootstrap';

const DB_NAME = 'panda_strength.db';

let _sqlite: SQLiteDatabase | null = null;
let _db: ExpoSQLiteDatabase<typeof schema> | null = null;

/** Zwraca (i przy pierwszym wywołaniu inicjalizuje) instancję Drizzle. */
export function getDb(): ExpoSQLiteDatabase<typeof schema> {
  if (_db) return _db;
  _sqlite = openDatabaseSync(DB_NAME);
  bootstrapSchema(_sqlite);
  _db = drizzle(_sqlite, { schema });
  return _db;
}

/** Natywnie baza otwiera się synchronicznie; web ładuje WASM asynchronicznie. */
export async function initDb(): Promise<void> {
  getDb();
}

/** Surowy uchwyt SQLite — dla operacji wsadowych (seed, eksport). */
export function getRawDb(): SQLiteDatabase {
  if (!_sqlite) getDb();
  return _sqlite!;
}

/** Liczba ćwiczeń w bazie — używane w teście sanity i statystykach. */
export function exerciseCount(): number {
  const r = getRawDb().getFirstSync<{ c: number }>('SELECT COUNT(*) AS c FROM exercises');
  return r?.c ?? 0;
}
