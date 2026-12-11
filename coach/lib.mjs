// Wspólne dla odbiornika i CLI trenera: katalog danych, zapis atomowy, walidacja, propozycje.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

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
  };
}

export function ensureDirs(p) {
  for (const d of [path.dirname(p.current), p.history, p.rejected, path.dirname(p.log)]) {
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
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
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
