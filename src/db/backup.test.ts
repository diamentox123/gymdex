import initSqlJs from 'sql.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bootstrapSchema } from './bootstrap';
import { wrapSqlJs, type SqlJsAdapter } from './web/sqljs-adapter';
import { SAMPLE_BACKUP } from './__fixtures__/backup-sample';

// backup.ts pobiera bazę z './client' — podstawiamy sql.js (tak jak na webie).
let raw: SqlJsAdapter;
vi.mock('./client', () => ({ getRawDb: () => raw }));

const { exportData, exportWorkoutsCsv, importData, dataSummary } = await import('./backup');
const SQL = await initSqlJs();

beforeEach(() => {
  raw = wrapSqlJs(new SQL.Database());
  bootstrapSchema(raw);
});

describe('import kopii zapasowej (format panda-backup.json)', () => {
  it('importuje wszystkie tabele i nadpisuje bieżące dane', () => {
    const { inserted } = importData(JSON.parse(JSON.stringify(SAMPLE_BACKUP)));
    expect(inserted).toMatchObject({ exercises: 1, routines: 1, workouts: 1, workout_exercises: 1, workout_sets: 2, settings: 1 });
    // Seed ćwiczeń został zastąpiony zawartością kopii.
    expect(dataSummary()).toEqual({ workouts: 1, exercises: 1, routines: 1 });
    const s = raw.getFirstSync<{ rest_default_sec: number; weekly_goal: number }>("SELECT * FROM settings WHERE id = 'app'");
    expect(s).toMatchObject({ rest_default_sec: 90, weekly_goal: 4 });
  });

  it('eksport po imporcie zwraca te same wiersze (round-trip)', () => {
    importData(SAMPLE_BACKUP);
    const out = exportData();
    expect(out.version).toBe(1);
    expect(out.tables.workout_sets).toEqual(SAMPLE_BACKUP.tables.workout_sets);
    expect(out.tables.workouts).toEqual(SAMPLE_BACKUP.tables.workouts);
    // Ponowny import własnego eksportu działa.
    expect(importData(JSON.parse(JSON.stringify(out))).inserted.workout_sets).toBe(2);
  });

  it('błędna kopia nie zmienia bazy', () => {
    const before = dataSummary();
    expect(() => importData({ version: 1, tables: { workouts: 'zepsute' } })).toThrow(/Uszkodzone/);
    expect(dataSummary()).toEqual(before);
  });

  it('błąd w trakcie wstawiania wycofuje całą transakcję', () => {
    const before = dataSummary();
    const broken = { version: 1, tables: { ...SAMPLE_BACKUP.tables, workouts: [{ id: 'x', nie_ma_takiej_kolumny: 1 }] } };
    expect(() => importData(broken)).toThrow();
    expect(dataSummary()).toEqual(before);
  });

  it('nazwa kolumny spoza schematu (np. wstrzyknięcie SQL) jest odrzucana', () => {
    const before = dataSummary();
    const evil = { version: 1, tables: { ...SAMPLE_BACKUP.tables, routines: [{ 'id") VALUES (1); DROP TABLE workouts; --': 1 }] } };
    expect(() => importData(evil)).toThrow(/nieznaną kolumnę/);
    expect(dataSummary()).toEqual(before);
  });
});

describe('eksport CSV', () => {
  it('zawiera ukończone serie z notatką ćwiczenia', () => {
    importData(SAMPLE_BACKUP);
    const csv = exportWorkoutsCsv('kg');
    const lines = csv.trim().split(/\r?\n/);
    expect(lines).toHaveLength(3);
    expect(csv).toContain('Wyciskanie testowe');
    expect(csv).toContain('82.5');
  });
});

describe('RIR w kopii i CSV (K43/K44)', () => {
  const withRir = () => {
    const b = JSON.parse(JSON.stringify(SAMPLE_BACKUP));
    b.tables.workout_sets[0].rir = 2;
    return b;
  };

  it('stara kopia bez klucza rir importuje się (rir = null)', () => {
    const old = JSON.parse(JSON.stringify(SAMPLE_BACKUP));
    for (const s of old.tables.workout_sets) delete s.rir;
    expect(importData(old).inserted.workout_sets).toBe(2);
    expect(exportData().tables.workout_sets.map((s) => (s as { rir: unknown }).rir)).toEqual([null, null]);
  });

  it('rir przechodzi przez eksport kopii i trafia do CSV', () => {
    importData(withRir());
    expect((exportData().tables.workout_sets[0] as { rir: unknown }).rir).toBe(2);
    const lines = exportWorkoutsCsv('kg').trim().split(/\r?\n/);
    expect(lines[0].endsWith(',RIR')).toBe(true);
    expect(lines[1]).toMatch(/,2$/);
    expect(lines[2]).toMatch(/,$/);
  });
});
