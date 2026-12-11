import { test, describe, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { startServer, snapshot, ORIGIN, TEST_KEY, COACH_DIR, tmpDataDir } from './testkit.mjs';
import { writeJsonAtomic, readJson } from './lib.mjs';

const listTree = (dir) => fs.readdirSync(dir, { recursive: true }).sort();

describe('start (K2)', () => {
  test('bez PANDA_COACH_KEY_SHA256 kończy się kodem ≠ 0 i komunikatem', () => {
    const env = { ...process.env };
    delete env.PANDA_COACH_KEY_SHA256;
    const r = spawnSync(process.execPath, [path.join(COACH_DIR, 'server.mjs')], { env, encoding: 'utf8', timeout: 10_000 });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /PANDA_COACH_KEY_SHA256/);
  });

  test('słucha tylko na 127.0.0.1', async () => {
    const s = await startServer();
    try {
      assert.equal(s.server.address().address, '127.0.0.1');
    } finally {
      await s.close();
    }
  });
});

describe('auth, CORS, nagłówki (K4–K6, K8)', () => {
  let s;
  before(async () => { s = await startServer(); });
  after(() => s.close());

  test('brak klucza → 401, zły → 401, dobry → 200', async () => {
    assert.equal((await s.api('/v1/health', { key: null })).status, 401);
    assert.equal((await s.api('/v1/health', { key: 'ZZZZ-0000-1111-2222-3333-4444-5555' })).status, 401);
    assert.equal((await s.api('/v1/health', { headers: { authorization: TEST_KEY } })).status, 401);
    const ok = await s.api('/v1/health');
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { ok: true, version: 1 });
  });

  test('klucz wpisany małymi literami, ze spacjami i O zamiast 0 działa', async () => {
    const typed = TEST_KEY.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o');
    assert.equal((await s.api('/v1/health', { key: typed })).status, 200);
  });

  test('preflight z dozwolonym originem → 204 z dokładnymi nagłówkami', async () => {
    const r = await fetch(`${s.base}/v1/sessions/w_abc123`, {
      method: 'OPTIONS',
      headers: { origin: ORIGIN, 'access-control-request-method': 'PUT', 'access-control-request-headers': 'authorization, content-type' },
    });
    assert.equal(r.status, 204);
    assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN);
    assert.equal(r.headers.get('access-control-allow-headers'), 'authorization, content-type, content-encoding');
    assert.equal(r.headers.get('access-control-allow-methods'), 'GET, PUT, POST');
    assert.equal(r.headers.get('access-control-max-age'), '600');
    assert.equal(r.headers.get('access-control-allow-credentials'), null);
  });

  test('obcy origin → 403 bez nagłówków CORS (także GET z kluczem)', async () => {
    for (const method of ['OPTIONS', 'GET']) {
      const r = await s.api('/v1/health', { method, headers: { origin: 'https://evil.example' } });
      assert.equal(r.status, 403);
      for (const [name] of r.headers) assert.ok(!name.startsWith('access-control-'), name);
    }
  });

  test('odpowiedź dla PWA ma ACAO równe originowi, nigdy *; każda ma no-store i nosniff', async () => {
    const responses = [
      await s.api('/v1/health', { headers: { origin: ORIGIN } }),
      await s.api('/v1/health', { key: null, headers: { origin: ORIGIN } }),
      await s.api('/v1/nope'),
    ];
    assert.equal(responses[0].headers.get('access-control-allow-origin'), ORIGIN);
    assert.equal(responses[1].headers.get('access-control-allow-origin'), ORIGIN);
    for (const r of responses) {
      assert.equal(r.headers.get('cache-control'), 'no-store');
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
      for (const [, value] of r.headers) assert.notEqual(value, '*');
    }
    assert.equal(responses[2].status, 404);
  });
});

describe('login Tailscale (K5)', () => {
  let s;
  before(async () => { s = await startServer({ tsLogin: 'owner@example.com' }); });
  after(() => s.close());

  test('dobry klucz bez nagłówka albo z innym loginem → 403, z właściwym → 200', async () => {
    assert.equal((await s.api('/v1/health')).status, 403);
    assert.equal((await s.api('/v1/health', { headers: { 'tailscale-user-login': 'vps@example.com' } })).status, 403);
    assert.equal((await s.api('/v1/health', { headers: { 'tailscale-user-login': 'owner@example.com' } })).status, 200);
  });
});

describe('walidacja (K7)', () => {
  let s;
  before(async () => { s = await startServer(); });
  after(() => s.close());

  test('ciało > 64 KB → 413', async () => {
    const r = await s.api('/v1/sessions/w_abc123', { method: 'PUT', body: JSON.stringify({ pad: 'x'.repeat(70_000) }) });
    assert.equal(r.status, 413);
    assert.deepEqual(await r.json(), { error: 'too_large' });
  });

  test('zły Content-Type → 415, zły JSON → 400', async () => {
    const r415 = await s.api('/v1/sessions/w_abc123', { method: 'PUT', body: '{}', headers: { 'content-type': 'text/plain' } });
    assert.equal(r415.status, 415);
    const r400 = await s.api('/v1/sessions/w_abc123', { method: 'PUT', body: '{"v":1,' });
    assert.equal(r400.status, 400);
  });

  test('nieznane pole, zakres, typ → 422 z nazwą pola', async () => {
    const cases = [
      [{ ...snapshot(), extra: 1 }, 'extra'],
      [snapshot({ rev: 1.5 }), 'rev'],
      [snapshot({ status: 'paused' }), 'status'],
      [(() => { const b = snapshot(); b.exercises[0].sets[0].weightKg = 501; return b; })(), 'exercises[0].sets[0].weightKg'],
      [(() => { const b = snapshot(); b.exercises[0].sets[0].reps = '8'; return b; })(), 'exercises[0].sets[0].reps'],
      [(() => { const b = snapshot(); b.exercises[1].hack = true; return b; })(), 'exercises[1].hack'],
      [snapshot({ notes: 'x'.repeat(501) }), 'notes'],
      [snapshot({ exercises: Array.from({ length: 31 }, () => snapshot().exercises[1]) }), 'exercises'],
      [snapshot({ sessionId: 'w_other' }), 'sessionId'],
    ];
    for (const [body, field] of cases) {
      const r = await s.api('/v1/sessions/w_abc123', { method: 'PUT', body });
      assert.equal(r.status, 422, field);
      assert.deepEqual(await r.json(), { error: 'invalid', field });
    }
  });

  test('sessionId spoza wzorca (path traversal) → 422 i nic poza katalogiem danych', async () => {
    const before = listTree(s.parent);
    for (const id of ['..%2F..%2Fevil', 'W_ABC', 'a'.repeat(41), '..%5C..']) {
      const r = await s.api(`/v1/sessions/${id}`, { method: 'PUT', body: snapshot({ sessionId: 'w_abc123' }) });
      assert.equal(r.status, 422, id);
      assert.equal((await r.json()).field, 'sessionId');
    }
    assert.deepEqual(listTree(s.parent).filter((f) => !f.includes('coach.log')), before.filter((f) => !f.includes('coach.log')));
  });
});

describe('limit żądań (K8)', () => {
  test('121. żądanie w minucie → 429 z Retry-After', async () => {
    let t = 1_000_000;
    const s = await startServer({ now: () => t });
    try {
      for (let i = 0; i < 120; i++) assert.equal((await s.api('/v1/health')).status, 200);
      const r = await s.api('/v1/health', { headers: { origin: ORIGIN } });
      assert.equal(r.status, 429);
      assert.equal(r.headers.get('retry-after'), '60');
      assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN);
      t += 60_001;
      assert.equal((await s.api('/v1/health')).status, 200);
    } finally {
      await s.close();
    }
  });
});

describe('zapis sesji (K9) i logi (K10)', () => {
  let s;
  before(async () => { s = await startServer(); });
  after(() => s.close());

  test('wyższy rev nadpisuje current.json sformatowanym JSON-em, niższy/równy nie', async () => {
    let r = await s.api('/v1/sessions/w_abc123', { method: 'PUT', body: snapshot({ rev: 5 }) });
    assert.deepEqual(await r.json(), { stored: true, rev: 5, suggestions: [] });
    const text = fs.readFileSync(s.paths.current, 'utf8');
    assert.match(text, /^\{\n {2}"v": 1,/);
    const saved = JSON.parse(text);
    assert.equal(saved.rev, 5);
    assert.equal(saved.active, true);
    assert.equal(typeof saved.receivedAt, 'number');

    for (const rev of [5, 4]) {
      r = await s.api('/v1/sessions/w_abc123', { method: 'PUT', body: snapshot({ rev, name: 'zmiana' }) });
      assert.deepEqual(await r.json(), { stored: false, rev: 5, suggestions: [] });
      assert.equal(fs.readFileSync(s.paths.current, 'utf8'), text);
    }
  });

  test('spóźniony stan starszej sesji nie zasłania trwającego treningu', async () => {
    const r = await s.api('/v1/sessions/w_old', { method: 'PUT', body: snapshot({ sessionId: 'w_old', startedAt: 1000, rev: 9 }) });
    assert.equal(r.status, 200);
    assert.equal(readJson(s.paths.current).sessionId, 'w_abc123');
  });

  test('status ended → kopia w history/ i current.json z active:false', async () => {
    const r = await s.api('/v1/sessions/w_abc123', { method: 'PUT', body: snapshot({ rev: 6, status: 'ended' }) });
    assert.equal(r.status, 200);
    assert.equal(readJson(s.paths.current).active, false);
    const files = fs.readdirSync(s.paths.history);
    assert.deepEqual(files, ['2026-12-11_w_abc123.json']);
    assert.equal(readJson(path.join(s.paths.history, files[0])).rev, 6);
  });

  test('coach.log: czas, metoda, ścieżka bez query, status, czas trwania; bez klucza i ciał', async () => {
    await s.api('/v1/health?debug=PRIVATE_QUERY');
    await s.api('/v1/sessions/w_abc123', { method: 'PUT', body: snapshot({ rev: 7, name: 'PRIVATE_BODY' }) });
    const log = fs.readFileSync(s.paths.log, 'utf8');
    const lines = log.trim().split('\n');
    assert.ok(lines.length >= 5);
    for (const line of lines) assert.match(line, /^\d{4}-\d\d-\d\dT[\d:.]+Z (GET|PUT|POST|OPTIONS) \/\S* \d{3} \d+ms$/);
    for (const banned of [TEST_KEY, TEST_KEY.replace(/-/g, ''), 'PRIVATE_QUERY', 'PRIVATE_BODY', 'Bearer']) {
      assert.ok(!log.includes(banned), banned);
    }
  });
});

describe('zapis atomowy', () => {
  test('nadpisuje przez plik tymczasowy i nie zostawia .tmp', () => {
    const { parent } = tmpDataDir();
    const file = path.join(parent, 'a.json');
    writeJsonAtomic(file, { a: 1 });
    writeJsonAtomic(file, { a: 2 });
    assert.deepEqual(readJson(file), { a: 2 });
    assert.deepEqual(fs.readdirSync(parent), ['a.json']);
    fs.rmSync(parent, { recursive: true });
  });

  test('nieudany rename zostawia stary plik nietknięty i sprząta .tmp', () => {
    const { parent } = tmpDataDir();
    const file = path.join(parent, 'a.json');
    writeJsonAtomic(file, { a: 1 });
    const renamed = mock.method(fs, 'renameSync', () => { throw Object.assign(new Error('disk'), { code: 'EIO' }); });
    try {
      assert.throws(() => writeJsonAtomic(file, { a: 2 }), /disk/);
    } finally {
      renamed.mock.restore();
    }
    assert.deepEqual(readJson(file), { a: 1 });
    assert.deepEqual(fs.readdirSync(parent), ['a.json']);
    fs.rmSync(parent, { recursive: true });
  });
});
