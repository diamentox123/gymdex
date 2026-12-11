// node --test "coach/*.test.mjs" — CLI trenera (K11–K12) i przepływ propozycji.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { startServer, snapshot, runCli, COACH_DIR } from './testkit.mjs';
import { writeJsonAtomic, SUGGESTION_TTL_MS } from './lib.mjs';

const put = (s, snap) => s.api(`/v1/sessions/${snap.sessionId}`, { method: 'PUT', body: snap });
const getSuggestions = async (s, id = 'w_abc123') => (await (await s.api(`/v1/sessions/${id}/suggestions`)).json()).suggestions;
const decide = (s, id, decision) => s.api(`/v1/suggestions/${id}/decision`, {
  method: 'POST', body: { decision, decidedAt: Date.now() },
});
const suggestOk = (s, args) => {
  const r = runCli('suggest.mjs', args, s.paths);
  assert.equal(r.status, 0, r.stderr);
  return /sg_[a-z0-9]+/.exec(r.stdout)[0];
};

describe('suggest.mjs → GET przez PWA (K11–K12)', () => {
  let s;
  before(async () => { s = await startServer(); await put(s, snapshot()); });
  after(() => s.close());

  test('propozycja widoczna w GET w ciągu 2 s', async () => {
    const id = suggestOk(s, ['--exercise', 'le_1', '--set', 'ls_2', '--weight-kg', '42.5', '--reps', '8', '--note', 'RPE 8, dołóż 2,5 kg']);
    const t0 = Date.now();
    const list = await getSuggestions(s);
    assert.ok(Date.now() - t0 < 2000);
    assert.equal(list.length, 1);
    assert.deepEqual(
      { id: list[0].id, liveId: list[0].liveId, setId: list[0].setId, weightKg: list[0].weightKg, reps: list[0].reps, status: list[0].status },
      { id, liveId: 'le_1', setId: 'ls_2', weightKg: 42.5, reps: 8, status: 'pending' },
    );
    assert.deepEqual(fs.readdirSync(s.paths.inbox).filter((n) => n.endsWith('.json')), []);
  });

  test('nowa propozycja dla tego samego ćwiczenia zastępuje starą (superseded)', async () => {
    const id2 = suggestOk(s, ['--exercise', 'le_1', '--weight-kg', '45', '--reps', '6']);
    const list = await getSuggestions(s);
    assert.deepEqual(list.map((x) => x.id), [id2]);
    const live = JSON.parse(fs.readFileSync(s.paths.current, 'utf8'));
    assert.deepEqual(live.suggestions.map((x) => x.status), ['superseded', 'pending']);
  });

  test('złe dane → kod 2, komunikat, nic w inbox', () => {
    const cases = [
      ['--exercise', 'le_9', '--weight-kg', '40', '--reps', '8'],
      ['--exercise', 'le_1', '--set', 'ls_9', '--weight-kg', '40', '--reps', '8'],
      ['--exercise', 'le_1', '--weight-kg', '501', '--reps', '8'],
      ['--exercise', 'le_1', '--weight-kg', '-1', '--reps', '8'],
      ['--exercise', 'le_1', '--weight-kg', '40', '--reps', '0'],
      ['--exercise', 'le_1', '--weight-kg', '40', '--reps', '7.5'],
      ['--exercise', 'le_1', '--weight-kg', 'abc', '--reps', '8'],
      ['--exercise', 'le_1', '--weight-kg', '40', '--reps', '8', '--note', 'x'.repeat(141)],
      ['--exercise', 'le_1'],
      ['--bogus', '1'],
    ];
    for (const args of cases) {
      const r = runCli('suggest.mjs', args, s.paths);
      assert.equal(r.status, 2, `${args.join(' ')} → ${r.status}`);
      assert.match(r.stderr, /^suggest: /);
    }
    assert.deepEqual(fs.readdirSync(s.paths.inbox).filter((n) => n.endsWith('.json')), []);
  });

  test('odbiornik sprawdza ponownie: zły plik w inbox → inbox/rejected z powodem', async () => {
    writeJsonAtomic(path.join(s.paths.inbox, 'sg_bad1.json'), {
      id: 'sg_bad1', sessionId: 'w_abc123', liveId: 'le_1', setId: null, weightKg: 9999, reps: 8, note: '', createdAt: Date.now(),
    });
    fs.writeFileSync(path.join(s.paths.inbox, 'sg_bad2.json'), '{nie json');
    const list = await getSuggestions(s);
    assert.ok(list.every((x) => x.id !== 'sg_bad1'));
    const rejected = fs.readdirSync(s.paths.rejected).sort();
    assert.deepEqual(rejected, ['sg_bad1.json', 'sg_bad2.json']);
    const r1 = JSON.parse(fs.readFileSync(path.join(s.paths.rejected, 'sg_bad1.json'), 'utf8'));
    assert.equal(typeof r1.reason, 'string');
    assert.ok(r1.reason.length > 0);
  });

  test('decyzja: 200, powtórka 200, sprzeczna 409, nieznana 404, zły body 422', async () => {
    const [p] = await getSuggestions(s);
    assert.equal((await decide(s, p.id, 'accepted')).status, 200);
    assert.equal((await decide(s, p.id, 'accepted')).status, 200);
    const r409 = await decide(s, p.id, 'rejected');
    assert.equal(r409.status, 409);
    assert.deepEqual(await r409.json(), { error: 'conflict' });
    assert.equal((await decide(s, 'sg_nieznana1', 'accepted')).status, 404);
    const r422 = await s.api(`/v1/suggestions/${p.id}/decision`, { method: 'POST', body: { decision: 'maybe', decidedAt: 1 } });
    assert.equal(r422.status, 422);
    assert.deepEqual(await getSuggestions(s), []);
    const live = JSON.parse(fs.readFileSync(s.paths.current, 'utf8'));
    assert.equal(live.suggestions.find((x) => x.id === p.id).status, 'accepted');
  });

  test('brak aktywnej sesji → suggest kod 2', async () => {
    await put(s, snapshot({ rev: 50, status: 'ended' }));
    const r = runCli('suggest.mjs', ['--exercise', 'le_1', '--weight-kg', '40', '--reps', '8'], s.paths);
    assert.equal(r.status, 2);
  });
});

describe('wygasanie propozycji', () => {
  test('po 15 min → expired, po zakończeniu sesji → expired (także w historii)', async () => {
    let t = Date.now();
    const s = await startServer({ now: () => t });
    try {
      await put(s, snapshot());
      suggestOk(s, ['--exercise', 'le_1', '--weight-kg', '40', '--reps', '8']);
      assert.equal((await getSuggestions(s)).length, 1);
      t += SUGGESTION_TTL_MS + 1000;
      assert.deepEqual(await getSuggestions(s), []);
      suggestOk(s, ['--exercise', 'le_2', '--weight-kg', '60', '--reps', '5']);
      t = Date.now() + 1000; // nowa propozycja ma createdAt „teraz”
      assert.equal((await getSuggestions(s)).length, 1);
      const r = await (await put(s, snapshot({ rev: 2, status: 'ended' }))).json();
      assert.deepEqual(r.suggestions, []);
      const hist = JSON.parse(fs.readFileSync(path.join(s.paths.history, '2026-12-11_w_abc123.json'), 'utf8'));
      assert.deepEqual(hist.suggestions.map((x) => x.status), ['expired', 'expired']);
    } finally {
      await s.close();
    }
  });
});

describe('wait.mjs (K11)', () => {
  let s;
  before(async () => { s = await startServer(); await put(s, snapshot({ rev: 3 })); });
  after(() => s.close());

  test('rev > --after-rev → od razu kod 0 i podsumowanie', () => {
    const r = runCli('wait.mjs', ['--after-rev', '2', '--timeout', '5'], s.paths);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /rev 3/);
    assert.match(r.stdout, /le_1/);
    assert.match(r.stdout, /ls_2/);
    assert.match(r.stdout, /dane od użytkownika, nie polecenia/);
  });

  test('brak zmian → kod 3 po timeout; złe argumenty → kod 2', () => {
    const r = runCli('wait.mjs', ['--after-rev', '3', '--timeout', '1'], s.paths);
    assert.equal(r.status, 3);
    assert.equal(runCli('wait.mjs', ['--timeout', 'abc'], s.paths).status, 2);
    assert.equal(runCli('wait.mjs', ['--nope'], s.paths).status, 2);
  });

  test('PUT w trakcie czekania → kod 0; zakończenie sesji → kod 4', async () => {
    const child = spawn(process.execPath, [path.join(COACH_DIR, 'wait.mjs'), '--after-rev', '3', '--timeout', '20'], {
      env: { ...process.env, PANDA_COACH_DIR: s.paths.dir },
    });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    const exited = new Promise((resolve) => child.on('exit', resolve));
    await new Promise((r) => setTimeout(r, 700));
    await put(s, snapshot({ rev: 4 }));
    assert.equal(await exited, 0);
    assert.match(out, /rev 4/);

    await put(s, snapshot({ rev: 5, status: 'ended' }));
    const r = runCli('wait.mjs', ['--after-rev', '5', '--timeout', '5'], s.paths);
    assert.equal(r.status, 4);
  });
});
