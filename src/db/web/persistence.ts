/**
 * Trwałość bazy na webie: cały plik SQLite (bajty z sql.js) w IndexedDB.
 *
 * sql.js trzyma bazę w pamięci, więc po każdej zmianie zapisujemy kopię.
 * Zmiany wykrywamy przez `total_changes()` — licznik zeruje się po
 * `export()` (sql.js otwiera bazę na nowo), więc > 0 znaczy „niezapisane”;
 * flaga `dirty` trzyma ten stan, dopóki zapis do IndexedDB się nie uda.
 * Zapis: co `intervalMs`, przy schowaniu karty (`visibilitychange`) i przy
 * `pagehide` — iOS może ubić PWA w tle bez dalszych zdarzeń.
 */
import type { Database, SqlJsStatic } from 'sql.js';
import { setStorageStatus } from './storage-status';

const IDB_NAME = 'panda-strength';
const STORE = 'sqlite';
const KEY = 'main';

function openIdb(idb: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = idb.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest, idb?: IDBFactory): Promise<T> {
  return openIdb(idb).then(
    (conn) =>
      new Promise<T>((resolve, reject) => {
        const t = conn.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = () => {
          conn.close();
          resolve(req.result as T);
        };
        t.onerror = t.onabort = () => {
          conn.close();
          reject(t.error ?? req.error);
        };
      })
  );
}

export async function loadDbBytes(idb?: IDBFactory): Promise<Uint8Array | null> {
  const v = await tx<unknown>('readonly', (s) => s.get(KEY), idb);
  return v instanceof Uint8Array ? v : v instanceof ArrayBuffer ? new Uint8Array(v) : null;
}

export function saveDbBytes(bytes: Uint8Array, idb?: IDBFactory): Promise<unknown> {
  return tx('readwrite', (s) => s.put(bytes, KEY), idb);
}

/**
 * Bazy, których ostatni `export()` nie trafił jeszcze do IndexedDB. Potrzebne,
 * bo `export()` zeruje `total_changes()` przed zapisem: bez tej flagi nieudany
 * zapis (brak miejsca, tryb prywatny) wyglądałby jak udany i nie byłby ponawiany.
 */
const dirty = new WeakSet<Database>();

/** true, gdy w bazie są zmiany jeszcze niezapisane w IndexedDB. */
export function hasUnsavedChanges(db: Database): boolean {
  return dirty.has(db) || Number(db.exec('SELECT total_changes()')[0]?.values[0]?.[0] ?? 0) > 0;
}

/**
 * Zapisuje bazę, jeśli ma niezapisane zmiany. Zwraca true, gdy zapisano.
 * Przy błędzie zapisu baza zostaje „brudna” (następne wywołanie ponowi zapis),
 * a stan błędu widzi UI (`storage-status`).
 */
export async function flushDb(db: Database, save: (b: Uint8Array) => Promise<unknown> = saveDbBytes): Promise<boolean> {
  if (!hasUnsavedChanges(db)) return false;
  dirty.add(db);
  try {
    await save(db.export());
  } catch (err) {
    setStorageStatus({ saveFailed: true });
    throw err;
  }
  // Zmiany zrobione w trakcie zapisu podbiją total_changes, więc nie zginą.
  dirty.delete(db);
  setStorageStatus({ saveFailed: false });
  return true;
}

/**
 * Uruchamia autozapis (z ponawianiem nieudanych zapisów co `intervalMs`);
 * zwraca funkcję zatrzymującą.
 */
export function startAutoSave(
  db: Database,
  intervalMs = 1500,
  save: (b: Uint8Array) => Promise<unknown> = saveDbBytes
): () => void {
  let busy = false;
  let again = false;
  const tick = () => {
    // Zdarzenie (np. pagehide) w trakcie zapisu nie przepada — zapis powtórzy się zaraz po nim.
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    flushDb(db, save)
      .catch((err) => console.warn('[db] zapis do IndexedDB nie powiódł się — ponowię', err))
      .finally(() => {
        busy = false;
        if (again) {
          again = false;
          tick();
        }
      });
  };
  const onHide = () => {
    if (document.visibilityState === 'hidden') tick();
  };
  const timer = setInterval(tick, intervalMs);
  const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
  if (hasDom) {
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', tick);
  }
  return () => {
    clearInterval(timer);
    if (hasDom) {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', tick);
    }
  };
}

/**
 * Otwiera bazę z bajtów zapisanych w IndexedDB i włącza autozapis.
 * Gdy odczyt się nie uda, zwraca pustą bazę BEZ autozapisu — inaczej pusta
 * baza nadpisałaby dane właściciela pod kluczem 'main'. UI pokazuje wtedy błąd.
 */
export async function openPersistentDb(
  SQL: SqlJsStatic,
  opts: {
    load?: () => Promise<Uint8Array | null>;
    save?: (b: Uint8Array) => Promise<unknown>;
    intervalMs?: number;
    /** Przygotowanie bazy (schemat, migracje) przed startem autozapisu. */
    prepare?: (db: Database) => void;
  } = {}
): Promise<{ db: Database; stopAutoSave: (() => void) | null }> {
  const { load = () => loadDbBytes(), save, intervalMs, prepare } = opts;
  let bytes: Uint8Array | null;
  try {
    bytes = await load();
  } catch (err) {
    console.warn('[db] odczyt z IndexedDB nie powiódł się — autozapis wyłączony', err);
    setStorageStatus({ loadFailed: true });
    const db = new SQL.Database();
    prepare?.(db);
    return { db, stopAutoSave: null };
  }
  const db = bytes ? new SQL.Database(bytes) : new SQL.Database();
  prepare?.(db);
  return { db, stopAutoSave: startAutoSave(db, intervalMs, save) };
}

/** Prosi przeglądarkę, by nie usuwała danych przy braku miejsca (Safari 15.2+). Wynik trafia do UI. */
export async function requestPersistentStorage(): Promise<boolean> {
  let ok = false;
  try {
    ok = (await navigator.storage?.persist?.()) ?? false;
  } catch {
    ok = false;
  }
  setStorageStatus({ persisted: ok });
  return ok;
}
