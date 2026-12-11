/**
 * Adapter sql.js → podzbiór synchronicznego API expo-sqlite, którego używa
 * aplikacja (execSync, runSync, getFirstSync, getAllSync, prepareSync).
 * Dzięki temu `backup.ts`, `repo-*.ts` i `bootstrap.ts` działają na webie
 * bez zmian. Czysta logika — testowana w Node (vitest).
 */
import type { BindParams, Database, SqlValue } from 'sql.js';

type Params = unknown[];

/** expo-sqlite przyjmuje parametry wariadycznie, jako tablicę albo obiekt nazwany. */
function toBind(params: Params): BindParams {
  const p = params.length === 1 && (Array.isArray(params[0]) || isPlainObject(params[0])) ? params[0] : params;
  if (Array.isArray(p)) return p.map(toValue);
  const out: Record<string, SqlValue> = {};
  for (const [k, v] of Object.entries(p as Record<string, unknown>)) out[k] = toValue(v);
  return out;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v != null && typeof v === 'object' && !(v instanceof Uint8Array);
}

/** sql.js nie binduje `undefined` ani boolean — mapujemy jak expo-sqlite. */
function toValue(v: unknown): SqlValue {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v as SqlValue;
}

export interface RunResult {
  changes: number;
  lastInsertRowId: number;
}

export function wrapSqlJs(db: Database) {
  const runResult = (): RunResult => {
    const id = db.exec('SELECT last_insert_rowid()')[0]?.values[0]?.[0];
    return { changes: db.getRowsModified(), lastInsertRowId: Number(id ?? 0) };
  };

  function getAllSync<T>(sql: string, ...params: Params): T[] {
    const stmt = db.prepare(sql);
    try {
      stmt.bind(toBind(params));
      const rows: T[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
      return rows;
    } finally {
      stmt.free();
    }
  }

  return {
    execSync(sql: string): void {
      db.exec(sql);
    },
    runSync(sql: string, ...params: Params): RunResult {
      db.run(sql, toBind(params));
      return runResult();
    },
    getAllSync,
    getFirstSync<T>(sql: string, ...params: Params): T | null {
      return getAllSync<T>(sql, ...params)[0] ?? null;
    },
    prepareSync(sql: string) {
      const stmt = db.prepare(sql);
      return {
        executeSync(...params: Params): RunResult {
          stmt.run(toBind(params));
          return runResult();
        },
        finalizeSync(): void {
          stmt.free();
        },
      };
    },
  };
}

export type SqlJsAdapter = ReturnType<typeof wrapSqlJs>;
