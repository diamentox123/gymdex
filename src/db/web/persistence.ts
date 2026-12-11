/**
 * Trwałość bazy na webie: cały plik SQLite (bajty z sql.js) w IndexedDB.
 *
 * sql.js trzyma bazę w pamięci, więc po każdej zmianie zapisujemy kopię.
 * Zmiany wykrywamy przez `total_changes()` — licznik zeruje się po
 * `export()` (sql.js otwiera bazę na nowo), więc > 0 znaczy „niezapisane”.
 * Zapis: co `intervalMs`, przy schowaniu karty (`visibilitychange`) i przy
 * `pagehide` — iOS może ubić PWA w tle bez dalszych zdarzeń.
 */
import type { Database } from 'sql.js';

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

/** true, gdy od ostatniego `export()` w bazie coś się zmieniło. */
export function hasUnsavedChanges(db: Database): boolean {
  return Number(db.exec('SELECT total_changes()')[0]?.values[0]?.[0] ?? 0) > 0;
}

/** Zapisuje bazę, jeśli ma niezapisane zmiany. Zwraca true, gdy zapisano. */
export async function flushDb(db: Database, save: (b: Uint8Array) => Promise<unknown> = saveDbBytes): Promise<boolean> {
  if (!hasUnsavedChanges(db)) return false;
  await save(db.export());
  return true;
}

/** Uruchamia autozapis; zwraca funkcję zatrzymującą. */
export function startAutoSave(db: Database, intervalMs = 1500): () => void {
  let busy = false;
  const tick = () => {
    if (busy) return;
    busy = true;
    flushDb(db)
      .catch((err) => console.warn('[db] zapis do IndexedDB nie powiódł się', err))
      .finally(() => {
        busy = false;
      });
  };
  const onHide = () => {
    if (document.visibilityState === 'hidden') tick();
  };
  const timer = setInterval(tick, intervalMs);
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', tick);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', tick);
  };
}

/** Prosi przeglądarkę, by nie usuwała danych przy braku miejsca (Safari 15.2+). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
