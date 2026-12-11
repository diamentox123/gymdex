// Wspólne dla odbiornika i CLI trenera: katalog danych, zapis atomowy, walidacja, propozycje.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

export const SESSION_ID_RE = /^[a-z0-9_-]{1,40}$/;
export const ITEM_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const SUGGESTION_ID_RE = /^sg_[a-z0-9]{1,40}$/;
export const SUGGESTION_TTL_MS = 15 * 60 * 1000;

/** Katalog danych: %USERPROFILE%\.panda-coach (PANDA_COACH_DIR tylko dla testów). */
export function dataPaths(dir = process.env.PANDA_COACH_DIR || path.join(os.homedir(), '.panda-coach')) {
  return {
    dir,
    env: path.join(dir, '.env'),
    current: path.join(dir, 'live', 'current.json'),
    history: path.join(dir, 'history'),
    suggestions: path.join(dir, 'suggestions'),
    inbox: path.join(dir, 'suggestions', 'inbox'),
    rejected: path.join(dir, 'suggestions', 'inbox', 'rejected'),
    log: path.join(dir, 'logs', 'coach.log'),
    context: path.join(dir, 'context'),
    contextLatest: path.join(dir, 'context', 'latest.json'),
  };
}

export function ensureDirs(p) {
  for (const d of [path.dirname(p.current), p.history, p.rejected, path.dirname(p.log), p.context]) {
    fs.mkdirSync(d, { recursive: true });
  }
}

/** Klucz jak wpisany przez człowieka → postać kanoniczna (Crockford: bez myślników, O→0, I/L→1). */
export function normalizeKey(key) {
  return String(key).toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

export function sha256Hex(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Zapis: plik tymczasowy obok celu + rename. Windows: rename potrafi chwilowo dać EPERM, gdy ktoś czyta plik. */
export function writeJsonAtomic(file, value) {
  writeFileAtomic(file, JSON.stringify(value, null, 2) + '\n');
}

export function writeFileAtomic(file, data) {
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmp, data);
    for (let attempt = 0; ; attempt++) {
      try {
        fs.renameSync(tmp, file);
        return;
      } catch (err) {
        if (attempt >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) throw err;
        sleepSync(25);
      }
    }
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}

export function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

// ---------- walidacja snapshotu (docs/coach-api.md §3) ----------

export class ValidationError extends Error {
  constructor(field) {
    super(`invalid field: ${field}`);
    this.field = field;
  }
}

const isInt = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
const isNum = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isStr = (v, max, re) => typeof v === 'string' && v.length <= max && (!re || re.test(v));
const orNull = (check) => (v) => v === null || check(v);

function checkObject(obj, rules, at) {
  if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) throw new ValidationError(at || 'body');
  for (const key of Object.keys(obj)) {
    if (!Object.hasOwn(rules, key)) throw new ValidationError(at ? `${at}.${key}` : key);
  }
  for (const [key, rule] of Object.entries(rules)) {
    const field = at ? `${at}.${key}` : key;
    const optional = rule.optional === true;
    const check = rule.check ?? rule;
    if (!Object.hasOwn(obj, key)) {
      if (optional) continue;
      throw new ValidationError(field);
    }
    if (!check(obj[key], field)) throw new ValidationError(field);
  }
}

function checkArray(arr, max, field, item) {
  if (!Array.isArray(arr) || arr.length > max) return false;
  arr.forEach((el, i) => item(el, `${field}[${i}]`));
  return true;
}

const SET_RULES = {
  setId: (v) => isStr(v, 64, ITEM_ID_RE),
  type: (v) => ['normal', 'warmup', 'drop', 'failure'].includes(v),
  weightKg: orNull((v) => isNum(v, 0, 500)),
  reps: orNull((v) => isInt(v, 0, 1000)),
  rpe: orNull((v) => isNum(v, 1, 10)),
  rir: orNull((v) => isNum(v, 0, 10)),
  durationSec: orNull((v) => isNum(v, 0, 86400)),
  distanceM: orNull((v) => isNum(v, 0, 1e6)),
  done: (v) => typeof v === 'boolean',
  prev: orNull((v) => isStr(v, 80)),
};

const EXERCISE_RULES = {
  liveId: (v) => isStr(v, 64, ITEM_ID_RE),
  exerciseId: (v) => isStr(v, 80) && v.length > 0,
  name: (v) => isStr(v, 80),
  inputType: (v) => isStr(v, 40),
  restSeconds: orNull((v) => isInt(v, 0, 3600)),
  notes: { optional: true, check: (v) => isStr(v, 500) },
  sets: (v, field) => checkArray(v, 30, field, (s, f) => checkObject(s, SET_RULES, f)),
};

const SNAPSHOT_RULES = {
  v: (v) => v === 1,
  sessionId: (v) => isStr(v, 40, SESSION_ID_RE),
  rev: (v) => isInt(v, 0, Number.MAX_SAFE_INTEGER),
  status: (v) => v === 'active' || v === 'ended',
  name: (v) => isStr(v, 80),
  startedAt: (v) => isInt(v, 0, 8.64e15),
  sentAt: (v) => isInt(v, 0, 8.64e15),
  notes: { optional: true, check: (v) => isStr(v, 500) },
  exercises: (v, field) => checkArray(v, 30, field, (e, f) => checkObject(e, EXERCISE_RULES, f)),
};

/** Rzuca ValidationError z nazwą pola. */
export function validateSnapshot(body) {
  checkObject(body, SNAPSHOT_RULES, '');
}

export function validateDecision(body) {
  checkObject(body, {
    decision: (v) => v === 'accepted' || v === 'rejected',
    decidedAt: (v) => isInt(v, 0, 8.64e15),
  }, '');
}

// ---------- propozycje ----------

/** Zwraca opis błędu albo null. Ten sam test w suggest.mjs i w odbiorniku (inbox). */
export function checkSuggestion(s, live) {
  if (!live || live.active !== true) return 'trening nie jest aktywny';
  if (s.sessionId !== live.sessionId) return 'inna sesja niż trwający trening';
  const ex = live.exercises.find((e) => e.liveId === s.liveId);
  if (!ex) return `nieznane ćwiczenie: ${s.liveId}`;
  if (s.setId !== null && !ex.sets.some((set) => set.setId === s.setId)) return `nieznana seria: ${s.setId}`;
  if (!isNum(s.weightKg, 0, 500)) return 'ciężar poza zakresem 0–500 kg';
  if (!isInt(s.reps, 1, 100)) return 'powtórzenia poza zakresem 1–100';
  if (typeof s.note !== 'string' || s.note.length > 140) return 'notatka dłuższa niż 140 znaków';
  if (!SUGGESTION_ID_RE.test(s.id) || !isInt(s.createdAt, 0, 8.64e15)) return 'zły identyfikator albo czas';
  const keys = ['id', 'sessionId', 'liveId', 'setId', 'weightKg', 'reps', 'note', 'createdAt'];
  if (Object.keys(s).some((k) => !keys.includes(k))) return 'nieznane pole';
  return null;
}

export function newSuggestionId() {
  return 'sg_' + Date.now().toString(36) + crypto.randomBytes(5).toString('hex');
}

// ---------- kontekst właściciela (docs/coach-api.md §6, D-014) ----------

/** = BACKUP_TABLES z src/lib/backup-schema.ts (kopia JSON aplikacji). */
export const CONTEXT_TABLES = [
  'exercises', 'routines', 'routine_exercises', 'routine_sets', 'workouts',
  'workout_exercises', 'workout_sets', 'personal_records', 'body_measurements', 'settings',
];
export const CONTEXT_MAX_GZIP = 1024 * 1024;
export const CONTEXT_MAX_JSON = 16 * 1024 * 1024;
const CONTEXT_MAX_ROWS = 100_000;
const ROW_KEY_RE = /^[a-z_]{1,40}$/;
const CTX_FILE_RE = /^ctx-(\d{1,16})\.json\.gz$/;

function checkRow(row) {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) return false;
  const keys = Object.keys(row);
  if (keys.length > 30) return false;
  return keys.every((k) => {
    const v = row[k];
    return ROW_KEY_RE.test(k) && (v === null || typeof v === 'boolean'
      || (typeof v === 'number' && Number.isFinite(v)) || isStr(v, 2000));
  });
}

/** Rzuca ValidationError z nazwą pola; hash liczony z JSON.stringify(tables), jak w PWA. */
export function validateContext(body) {
  checkObject(body, {
    v: (v) => v === 1,
    generatedAt: (v) => isInt(v, 0, 8.64e15),
    hash: (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v),
    tables: (v) => typeof v === 'object' && v !== null && !Array.isArray(v),
  }, '');
  for (const [name, rows] of Object.entries(body.tables)) {
    const field = `tables.${name}`;
    if (!CONTEXT_TABLES.includes(name) || !Array.isArray(rows) || rows.length > CONTEXT_MAX_ROWS) {
      throw new ValidationError(field);
    }
    const bad = rows.findIndex((row) => !checkRow(row));
    if (bad >= 0) throw new ValidationError(`${field}[${bad}]`);
  }
  if (sha256Hex(JSON.stringify(body.tables)) !== body.hash) throw new ValidationError('hash');
}

export const contextFile = (paths, generatedAt) => path.join(paths.context, `ctx-${generatedAt}.json.gz`);

/** Pliki ctx-* od najnowszego. */
export function listContextFiles(paths) {
  let names;
  try {
    names = fs.readdirSync(paths.context);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  return names.map((n) => CTX_FILE_RE.exec(n)).filter(Boolean)
    .map((m) => ({ name: m[0], generatedAt: Number(m[1]) }))
    .sort((a, b) => b.generatedAt - a.generatedAt);
}

/** Najnowszy zapisany kontekst: { meta, tables } albo null. */
export function readStoredContext(paths) {
  const meta = readJson(paths.contextLatest);
  if (!meta) return null;
  let gz;
  try {
    gz = fs.readFileSync(contextFile(paths, meta.generatedAt));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  const body = JSON.parse(zlib.gunzipSync(gz, { maxOutputLength: CONTEXT_MAX_JSON }).toString('utf8'));
  return { meta, tables: body.tables };
}
