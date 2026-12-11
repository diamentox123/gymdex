// Odbiornik „Trener na żywo” — tylko 127.0.0.1, na zewnątrz wyłącznie przez `tailscale serve` (D-003, D-004).
// Kontrakt: docs/coach-api.md. Uruchomienie: node --env-file=%USERPROFILE%\.panda-coach\.env coach/server.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  dataPaths, ensureDirs, normalizeKey, sha256Hex, writeJsonAtomic, writeFileAtomic, readJson,
  validateContext, contextFile, listContextFiles, CONTEXT_TABLES, CONTEXT_MAX_GZIP, CONTEXT_MAX_JSON,
  validateSnapshot, validateDecision, ValidationError, checkSuggestion,
  SESSION_ID_RE, SUGGESTION_ID_RE, SUGGESTION_TTL_MS,
} from './lib.mjs';

export const HOST = '127.0.0.1';
const MAX_BODY = 64 * 1024;
const RATE_LIMIT = 120;
const RATE_WINDOW_MS = 60_000;
const INBOX_POLL_MS = 500;
const CONTEXT_KEEP = 3;
const DRAIN_MAX = 2 * 1024 * 1024;

class HttpError extends Error {
  constructor(status, code, field) {
    super(code);
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

/** Konfiguracja z env; rzuca Error z komunikatem dla właściciela. */
export function loadConfig(env) {
  const keySha256 = (env.PANDA_COACH_KEY_SHA256 || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(keySha256)) {
    throw new Error('Brak PANDA_COACH_KEY_SHA256 (64 znaki hex) w env. Uruchom: node coach/gen-key.mjs');
  }
  const port = Number(env.PANDA_COACH_PORT || 4780);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Zły PANDA_COACH_PORT');
  return {
    keySha256,
    port,
    origin: env.PANDA_COACH_ORIGIN || 'https://diamentox123.github.io',
    tsLogin: (env.PANDA_COACH_TS_LOGIN || '').trim() || null,
  };
}

function localDate(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function createCoachServer(config, { paths = dataPaths(), now = Date.now, quiet = false } = {}) {
  ensureDirs(paths);
  const keyHash = Buffer.from(config.keySha256, 'hex');
  const hits = [];

  // ---------- propozycje: suggestions/<sessionId>.json ----------
  const suggestionsFile = (sessionId) => path.join(paths.suggestions, `${sessionId}.json`);
  const loadSuggestions = (sessionId) => readJson(suggestionsFile(sessionId))?.suggestions ?? [];

  function saveSuggestions(sessionId, list) {
    writeJsonAtomic(suggestionsFile(sessionId), { sessionId, suggestions: list });
    // current.json i historia niosą aktualne statusy, żeby trener widział decyzje.
    const live = readJson(paths.current);
    if (live?.sessionId === sessionId) writeJsonAtomic(paths.current, { ...live, suggestions: list });
    for (const name of fs.readdirSync(paths.history)) {
      if (!name.endsWith(`_${sessionId}.json`)) continue;
      const file = path.join(paths.history, name);
      writeJsonAtomic(file, { ...readJson(file), suggestions: list });
    }
  }

  function expire(list, ended) {
    let changed = false;
    for (const s of list) {
      if (s.status === 'pending' && (ended || now() - s.createdAt > SUGGESTION_TTL_MS)) {
        s.status = 'expired';
        changed = true;
      }
    }
    return changed;
  }

  function pendingFor(sessionId) {
    const list = loadSuggestions(sessionId);
    if (expire(list, false)) saveSuggestions(sessionId, list);
    return list.filter((s) => s.status === 'pending');
  }

  /** Pliki z suggest.mjs: sprawdź ponownie, przenieś do magazynu albo do inbox/rejected z powodem. */
  function processInbox() {
    for (const name of fs.readdirSync(paths.inbox)) {
      if (!name.endsWith('.json')) continue;
      const file = path.join(paths.inbox, name);
      let s = null;
      let reason;
      try {
        s = JSON.parse(fs.readFileSync(file, 'utf8'));
        reason = checkSuggestion(s, readJson(paths.current));
      } catch {
        reason = 'nieczytelny plik propozycji';
      }
      if (reason) {
        writeJsonAtomic(path.join(paths.rejected, name), { reason, suggestion: s });
      } else {
        const list = loadSuggestions(s.sessionId);
        for (const old of list) {
          if (old.status === 'pending' && old.liveId === s.liveId) old.status = 'superseded';
        }
        list.push({ ...s, status: 'pending' });
        saveSuggestions(s.sessionId, list);
      }
      fs.rmSync(file, { force: true });
    }
  }

  // ---------- trasy ----------
  async function putSession(req, sessionId) {
    const body = await readJsonBody(req);
    validateSnapshot(body);
    if (body.sessionId !== sessionId) throw new ValidationError('sessionId');
    const live = readJson(paths.current);
    if (live?.sessionId === sessionId && live.rev >= body.rev) {
      return { stored: false, rev: live.rev, suggestions: pendingFor(sessionId) };
    }
    const ended = body.status === 'ended';
    const list = loadSuggestions(sessionId);
    if (ended && expire(list, true)) writeJsonAtomic(suggestionsFile(sessionId), { sessionId, suggestions: list });
    const record = { ...body, receivedAt: now(), active: !ended, suggestions: list };
    // Spóźniony stan starszej sesji (outbox) nie zasłania trwającego, nowszego treningu.
    const olderThanLive = live && live.sessionId !== sessionId && live.active && live.startedAt > body.startedAt;
    if (!olderThanLive) writeJsonAtomic(paths.current, record);
    if (ended) writeJsonAtomic(path.join(paths.history, `${localDate(body.startedAt)}_${sessionId}.json`), record);
    return { stored: true, rev: body.rev, suggestions: list.filter((s) => s.status === 'pending') };
  }

  async function postDecision(req, id) {
    const body = await readJsonBody(req);
    validateDecision(body);
    for (const name of fs.readdirSync(paths.suggestions)) {
      if (!name.endsWith('.json')) continue;
      const sessionId = name.slice(0, -5);
      const list = loadSuggestions(sessionId);
      const s = list.find((x) => x.id === id);
      if (!s) continue;
      if (s.status === body.decision) return { ok: true };
      if (s.status === 'accepted' || s.status === 'rejected') throw new HttpError(409, 'conflict');
      s.status = body.decision;
      s.decidedAt = body.decidedAt;
      saveSuggestions(sessionId, list);
      return { ok: true };
    }
    throw new HttpError(404, 'not_found');
  }

  // ---------- kontekst właściciela: context/ (docs/coach-api.md §6) ----------
  async function putContext(req) {
    const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const encoding = (req.headers['content-encoding'] || '').trim().toLowerCase();
    if (type !== 'application/json' || encoding !== 'gzip') throw new HttpError(415, 'unsupported_type');
    const gz = await readRawBody(req, CONTEXT_MAX_GZIP);
    let body;
    try {
      // Limit po rozpakowaniu pilnuje zlib w trakcie strumienia (gzip-bomba → 413, bez 200 MB w RAM).
      const json = await new Promise((resolve, reject) => {
        zlib.gunzip(gz, { maxOutputLength: CONTEXT_MAX_JSON }, (err, out) => (err ? reject(err) : resolve(out)));
      });
      body = JSON.parse(json.toString('utf8'));
    } catch (err) {
      if (err.code === 'ERR_BUFFER_TOO_LARGE') throw new HttpError(413, 'too_large');
      throw new HttpError(400, 'bad_json');
    }
    validateContext(body);
    const { generatedAt, hash } = body;
    const latest = readJson(paths.contextLatest);
    if (latest && (latest.hash === hash || latest.generatedAt >= generatedAt)) {
      return { stored: false, generatedAt: latest.generatedAt, hash: latest.hash };
    }
    writeFileAtomic(contextFile(paths, generatedAt), gz);
    const rows = Object.fromEntries(CONTEXT_TABLES.map((t) => [t, body.tables[t]?.length ?? 0]));
    writeJsonAtomic(paths.contextLatest, { v: 1, generatedAt, hash, receivedAt: now(), bytes: gz.length, rows });
    for (const old of listContextFiles(paths).slice(CONTEXT_KEEP)) {
      fs.rmSync(path.join(paths.context, old.name), { force: true });
    }
    return { stored: true, generatedAt, hash };
  }

  function getContext() {
    const meta = readJson(paths.contextLatest);
    if (!meta) throw new HttpError(404, 'not_found');
    return { v: meta.v, generatedAt: meta.generatedAt, hash: meta.hash, receivedAt: meta.receivedAt, rows: meta.rows };
  }

  async function route(req, parts) {
    const { method } = req;
    if (parts[0] !== 'v1') throw new HttpError(404, 'not_found');
    if (method === 'GET' && parts.length === 2 && parts[1] === 'health') return { ok: true, version: 1 };
    if (parts.length === 2 && parts[1] === 'context') {
      if (method === 'PUT') return putContext(req);
      if (method === 'GET') return getContext();
    }
    if (parts[1] === 'sessions' && (parts.length === 3 || (parts.length === 4 && parts[3] === 'suggestions'))) {
      if (!SESSION_ID_RE.test(parts[2])) throw new ValidationError('sessionId');
      if (method === 'PUT' && parts.length === 3) return putSession(req, parts[2]);
      if (method === 'GET' && parts.length === 4) {
        processInbox();
        return { suggestions: pendingFor(parts[2]) };
      }
    }
    if (method === 'POST' && parts[1] === 'suggestions' && parts.length === 4 && parts[3] === 'decision') {
      if (!SUGGESTION_ID_RE.test(parts[2])) throw new ValidationError('id');
      return postDecision(req, parts[2]);
    }
    throw new HttpError(404, 'not_found');
  }

  // ---------- warstwa HTTP ----------
  function checkAuth(req) {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    const got = m ? crypto.createHash('sha256').update(normalizeKey(m[1]), 'utf8').digest() : Buffer.alloc(32);
    if (!crypto.timingSafeEqual(got, keyHash) || !m) throw new HttpError(401, 'unauthorized');
    if (config.tsLogin && req.headers['tailscale-user-login'] !== config.tsLogin) throw new HttpError(403, 'forbidden');
  }

  function rateLimit(res) {
    const t = now();
    while (hits.length && hits[0] <= t - RATE_WINDOW_MS) hits.shift();
    if (hits.length >= RATE_LIMIT) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((hits[0] + RATE_WINDOW_MS - t) / 1000))));
      throw new HttpError(429, 'rate_limited');
    }
    hits.push(t);
  }

  async function readJsonBody(req) {
    const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (type !== 'application/json') throw new HttpError(415, 'unsupported_type');
    // Content-Encoding (gzip) tylko na /v1/context; gdzie indziej ciało musi być zwykłym JSON.
    const encoding = (req.headers['content-encoding'] || 'identity').trim().toLowerCase();
    if (encoding !== 'identity') throw new HttpError(415, 'unsupported_type');
    const raw = await readRawBody(req, MAX_BODY);
    try {
      return JSON.parse(raw.toString('utf8'));
    } catch {
      throw new HttpError(400, 'bad_json');
    }
  }

  /** Ciało do max bajtów: Content-Length sprawdzany od razu, potem liczenie w trakcie czytania. */
  function readRawBody(req, max) {
    if (Number(req.headers['content-length']) > max) return Promise.reject(new HttpError(413, 'too_large'));
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > max) {
          req.removeAllListeners('data');
          reject(new HttpError(413, 'too_large'));
        } else chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
  }

  function logLine(method, pathname, status, ms) {
    const line = `${new Date(now()).toISOString()} ${method} ${pathname.slice(0, 200)} ${status} ${ms}ms`;
    if (!quiet) console.log(line);
    try {
      fs.appendFileSync(paths.log, line + '\n');
    } catch (err) {
      console.error(`coach.log: ${err.code}`);
    }
  }

  async function handle(req, res) {
    const t0 = performance.now();
    const pathname = new URL(req.url, 'http://localhost').pathname;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Vary', 'Origin');
    let status = 200;
    let payload;
    try {
      const origin = req.headers.origin;
      if (origin !== undefined && origin !== config.origin) throw new HttpError(403, 'forbidden');
      if (origin) res.setHeader('Access-Control-Allow-Origin', config.origin);
      rateLimit(res);
      if (req.method === 'OPTIONS') {
        if (!origin) throw new HttpError(403, 'forbidden');
        res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type, content-encoding');
        res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST');
        res.setHeader('Access-Control-Max-Age', '600');
        status = 204;
      } else {
        checkAuth(req);
        payload = await route(req, pathname.split('/').filter(Boolean));
      }
    } catch (err) {
      if (err instanceof ValidationError) {
        status = 422;
        payload = { error: 'invalid', field: err.field };
      } else if (err instanceof HttpError) {
        status = err.status;
        payload = err.field ? { error: err.code, field: err.field } : { error: err.code };
      } else {
        status = 500;
        payload = { error: 'internal' };
        console.error(`coach: ${err.message}`);
      }
    }
    if (!req.complete) {
      // Niedoczytane ciało (413/415/401…): odpowiedz, zamknij połączenie, resztę wyrzuć
      // (do 2 MB — powyżej limitu kontekstu 1 MB — potem zrywamy): klient dostaje kod zamiast ECONNRESET.
      res.setHeader('Connection', 'close');
      let drained = 0;
      req.removeAllListeners('data');
      req.on('data', (c) => { drained += c.length; if (drained > DRAIN_MAX) req.destroy(); });
      req.resume();
    }
    if (payload === undefined) {
      res.writeHead(status).end();
    } else {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(payload));
    }
    logLine(req.method, pathname, status, Math.round(performance.now() - t0));
  }

  const server = http.createServer((req, res) => void handle(req, res));
  server.headersTimeout = 5_000;
  server.requestTimeout = 10_000;
  const inboxTimer = setInterval(() => {
    try {
      processInbox();
    } catch (err) {
      console.error(`coach inbox: ${err.message}`);
    }
  }, INBOX_POLL_MS);
  inboxTimer.unref();
  server.on('close', () => clearInterval(inboxTimer));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let config;
  try {
    config = loadConfig(process.env);
  } catch (err) {
    console.error(`panda-coach: ${err.message}`);
    process.exit(78); // błąd konfiguracji — start-coach.cmd nie restartuje
  }
  const server = createCoachServer(config);
  server.on('error', (err) => {
    console.error(`panda-coach: ${err.code || err.message}`);
    process.exit(1);
  });
  server.listen(config.port, HOST, () => console.log(`panda-coach: nasłuch ${HOST}:${config.port}`));

  // Samoprzeładowanie: zmiana coach/*.mjs albo .env → wyjście 0, pętla start-coach.cmd
  // uruchamia nową wersję (bez udziału właściciela).
  let reloadTimer = null;
  const reload = (why) => {
    if (reloadTimer) return;
    reloadTimer = setTimeout(() => {
      console.log(`panda-coach: przeładowanie (${why})`);
      server.close();
      process.exit(0);
    }, 1000);
  };
  const watchDir = (dir, match) => {
    try {
      fs.watch(dir, (_event, name) => { if (name && match(String(name))) reload(String(name)); }).unref();
    } catch (err) {
      console.error(`panda-coach: brak obserwacji ${dir}: ${err.code || err.message}`);
    }
  };
  watchDir(path.dirname(fileURLToPath(import.meta.url)), (n) => n.endsWith('.mjs') && !n.endsWith('.test.mjs'));
  watchDir(dataPaths().dir, (n) => n === '.env');
}
