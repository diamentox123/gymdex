import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { IDBFactory } from 'fake-indexeddb';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { bootstrapSchema } from '../bootstrap';
import { wrapSqlJs } from './sqljs-adapter';
import { flushDb, hasUnsavedChanges, loadDbBytes, openPersistentDb, saveDbBytes, startAutoSave } from './persistence';
import { getStorageStatus, setStorageStatus } from './storage-status';

let SQL: SqlJsStatic;
beforeAll(async () => {
  SQL = await initSqlJs();
});

function freshDb() {
  const db = new SQL.Database();
  const raw = wrapSqlJs(db);
  bootstrapSchema(raw);
  return { db, raw };
}

describe('adapter sql.js (API jak expo-sqlite)', () => {
  it('bootstrap tworzy schemat, seed ćwiczeń i ustawienia', () => {
    const { raw } = freshDb();
    expect(raw.getFirstSync<{ c: number }>('SELECT COUNT(*) AS c FROM exercises')!.c).toBeGreaterThan(50);
    const s = raw.getFirstSync<{ weekly_goal: number; rest_sound: number }>("SELECT * FROM settings WHERE id = 'app'");
    expect(s).toMatchObject({ weekly_goal: 4, rest_sound: 1 });
  });

  it('bootstrap jest idempotentny (drugie uruchomienie nie dubluje seeda)', () => {
    const { raw } = freshDb();
    const before = raw.getFirstSync<{ c: number }>('SELECT COUNT(*) AS c FROM exercises')!.c;
    bootstrapSchema(raw);
    expect(raw.getFirstSync<{ c: number }>('SELECT COUNT(*) AS c FROM exercises')!.c).toBe(before);
  });

  it('runSync obsługuje parametry wariadyczne, tablicę, obiekt, boolean i undefined', () => {
    const { raw } = freshDb();
    raw.runSync('INSERT INTO routines (id, name, notes, order_index, created_at) VALUES (?, ?, ?, ?, ?)', 'a', 'A', undefined, 0, 1);
    raw.runSync('INSERT INTO routines (id, name, notes, order_index, created_at) VALUES (?, ?, ?, ?, ?)', ['b', 'B', null, true, 2]);
    const res = raw.runSync('UPDATE routines SET name = $n WHERE id = $id', { $n: 'AA', $id: 'a' });
    expect(res.changes).toBe(1);
    const rows = raw.getAllSync<{ id: string; name: string; notes: null; order_index: number }>('SELECT * FROM routines ORDER BY id');
    expect(rows.map((r) => [r.id, r.name, r.notes, r.order_index])).toEqual([
      ['a', 'AA', null, 0],
      ['b', 'B', null, 1],
    ]);
  });

  it('prepareSync / executeSync / finalizeSync', () => {
    const { raw } = freshDb();
    const st = raw.prepareSync('INSERT INTO routines (id, name, order_index, created_at) VALUES (?, ?, 0, 0)');
    st.executeSync(['x', 'X']);
    st.executeSync(['y', 'Y']);
    st.finalizeSync();
    expect(raw.getFirstSync<{ c: number }>('SELECT COUNT(*) AS c FROM routines')!.c).toBe(2);
  });
});

describe('trwałość w IndexedDB', () => {
  it('zapis → odczyt bajtów przywraca bazę z danymi', async () => {
    const idb = new IDBFactory();
    const { db, raw } = freshDb();
    raw.runSync("INSERT INTO routines (id, name, order_index, created_at) VALUES ('p', 'Pull', 0, 0)");
    expect(await loadDbBytes(idb)).toBeNull();
    await saveDbBytes(db.export(), idb);
    const bytes = await loadDbBytes(idb);
    expect(bytes).toBeInstanceOf(Uint8Array);
    const again = wrapSqlJs(new SQL.Database(bytes!));
    bootstrapSchema(again);
    expect(again.getFirstSync<{ name: string }>("SELECT name FROM routines WHERE id = 'p'")!.name).toBe('Pull');
  });

  it('flushDb zapisuje tylko, gdy są niezapisane zmiany', async () => {
    const { db, raw } = freshDb();
    const saved: Uint8Array[] = [];
    const save = async (b: Uint8Array) => saved.push(b);
    expect(hasUnsavedChanges(db)).toBe(true); // seed
    expect(await flushDb(db, save)).toBe(true);
    expect(hasUnsavedChanges(db)).toBe(false);
    expect(await flushDb(db, save)).toBe(false);
    raw.runSync("INSERT INTO routines (id, name, order_index, created_at) VALUES ('q', 'Q', 0, 0)");
    expect(await flushDb(db, save)).toBe(true);
    expect(saved).toHaveLength(2);
    // Po export() dane wciąż są w bazie.
    expect(raw.getFirstSync<{ c: number }>("SELECT COUNT(*) AS c FROM routines WHERE id = 'q'")!.c).toBe(1);
  });
});

describe('ochrona danych przy błędach IndexedDB', () => {
  const waitFor = async (cond: () => boolean, ms = 1000) => {
    const end = Date.now() + ms;
    while (!cond() && Date.now() < end) await new Promise((r) => setTimeout(r, 5));
    expect(cond()).toBe(true);
  };

  it('błąd odczytu IDB: pusta baza bez autozapisu, dane pod kluczem main nietknięte', async () => {
    const idb = new IDBFactory();
    const { db: owner, raw } = freshDb();
    raw.runSync("INSERT INTO routines (id, name, order_index, created_at) VALUES ('own', 'Dane właściciela', 0, 0)");
    const ownerBytes = owner.export();
    await saveDbBytes(ownerBytes, idb);

    const saves: Uint8Array[] = [];
    const { db, stopAutoSave } = await openPersistentDb(SQL, {
      load: () => Promise.reject(new DOMException('read failed', 'UnknownError')),
      save: async (b) => saves.push(b),
      intervalMs: 5,
      prepare: (d) => bootstrapSchema(wrapSqlJs(d)),
    });
    expect(stopAutoSave).toBeNull();
    expect(getStorageStatus().loadFailed).toBe(true);
    wrapSqlJs(db).runSync("INSERT INTO routines (id, name, order_index, created_at) VALUES ('x', 'X', 0, 0)");
    await new Promise((r) => setTimeout(r, 40));
    expect(saves).toHaveLength(0);
    expect(await loadDbBytes(idb)).toEqual(ownerBytes);
    setStorageStatus({ loadFailed: false });
  });

  it('udany odczyt: baza z IDB, schemat przygotowany, autozapis działa', async () => {
    const idb = new IDBFactory();
    const { db: owner, raw } = freshDb();
    raw.runSync("INSERT INTO routines (id, name, order_index, created_at) VALUES ('own', 'Own', 0, 0)");
    await saveDbBytes(owner.export(), idb);
    const { db, stopAutoSave } = await openPersistentDb(SQL, {
      load: () => loadDbBytes(idb),
      save: (b) => saveDbBytes(b, idb),
      intervalMs: 5,
      prepare: (d) => bootstrapSchema(wrapSqlJs(d)),
    });
    const r = wrapSqlJs(db);
    expect(r.getFirstSync<{ name: string }>("SELECT name FROM routines WHERE id = 'own'")!.name).toBe('Own');
    r.runSync("INSERT INTO routines (id, name, order_index, created_at) VALUES ('new', 'New', 1, 0)");
    await waitFor(() => !hasUnsavedChanges(db));
    stopAutoSave!();
    const again = wrapSqlJs(new SQL.Database((await loadDbBytes(idb))!));
    expect(again.getFirstSync<{ c: number }>('SELECT COUNT(*) AS c FROM routines')!.c).toBe(2);
  });

  it('nieudany zapis zostawia bazę „brudną”, pokazuje błąd i jest ponawiany', async () => {
    const { db, raw } = freshDb();
    await flushDb(db, async () => {});
    raw.runSync("INSERT INTO routines (id, name, order_index, created_at) VALUES ('w', 'W', 0, 0)");

    const quota = () => Promise.reject(new DOMException('full', 'QuotaExceededError'));
    await expect(flushDb(db, quota)).rejects.toThrow('full');
    expect(hasUnsavedChanges(db)).toBe(true); // mimo że export() wyzerował total_changes
    expect(getStorageStatus().saveFailed).toBe(true);

    // Autozapis ponawia: pierwsza próba pada, kolejna się udaje.
    let attempts = 0;
    const saved: Uint8Array[] = [];
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const stop = startAutoSave(db, 5, (b) => (++attempts === 1 ? quota() : (saved.push(b), Promise.resolve())));
    await waitFor(() => saved.length === 1);
    stop();
    warn.mockRestore();
    expect(attempts).toBe(2);
    expect(hasUnsavedChanges(db)).toBe(false);
    expect(getStorageStatus().saveFailed).toBe(false);
    const again = wrapSqlJs(new SQL.Database(saved[0]));
    expect(again.getFirstSync<{ name: string }>("SELECT name FROM routines WHERE id = 'w'")!.name).toBe('W');
  });
});
