import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { IDBFactory } from 'fake-indexeddb';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrapSchema } from '../bootstrap';
import { wrapSqlJs } from './sqljs-adapter';
import { flushDb, hasUnsavedChanges, loadDbBytes, saveDbBytes } from './persistence';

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
