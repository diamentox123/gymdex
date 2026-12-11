import { describe, expect, it } from 'vitest';
import {
  acceptTarget,
  backoffMs,
  buildSnapshot,
  CoachOutbox,
  isValidKey,
  normalizeKey,
  normalizeUrl,
  sessionIdFor,
  suggestionLabel,
  visibleSuggestions,
  type HttpResult,
  type KeyValueStore,
  type LiveExerciseLike,
  type SessionLike,
  type Suggestion,
} from './coach-core';

const KEY = 'ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345';

describe('normalizeKey (D-009)', () => {
  it('uppercases, strips spaces/dashes and maps O→0, I/L→1', () => {
    expect(normalizeKey(' abcd-efgh jkmn ')).toBe('ABCDEFGHJKMN');
    expect(normalizeKey('o-O-i-I-l-L')).toBe('001111');
  });
  it('validates 28 Crockford characters', () => {
    expect(isValidKey(KEY)).toBe(true);
    expect(isValidKey(KEY.toLowerCase().replace(/-/g, ' '))).toBe(true);
    expect(isValidKey('ABCD-EFGH')).toBe(false);
    expect(isValidKey(KEY.replace('A', 'U'))).toBe(false);
  });
});

describe('normalizeUrl', () => {
  it('accepts only https *.ts.net:8443', () => {
    expect(normalizeUrl('https://pc.tail1234.ts.net:8443/')).toBe('https://pc.tail1234.ts.net:8443');
    expect(normalizeUrl('http://pc.tail1234.ts.net:8443')).toBeNull();
    expect(normalizeUrl('https://pc.tail1234.ts.net')).toBeNull();
    expect(normalizeUrl('https://evil.com:8443')).toBeNull();
    expect(normalizeUrl('http://127.0.0.1:4790')).toBeNull();
  });
  it('allows loopback only when asked', () => {
    expect(normalizeUrl('http://127.0.0.1:4790', true)).toBe('http://127.0.0.1:4790');
  });
});

const session: SessionLike = {
  name: 'Push',
  notes: '',
  startedAt: 1_700_000_000_000,
  exercises: [
    {
      id: 'le_1',
      exerciseId: 'bench',
      name: 'Wyciskanie',
      inputType: 'weight_reps',
      restSeconds: 120,
      notes: '',
      sets: [
        { id: 'ls_1', type: 'normal', weight: '100', reps: '5', rpe: '', rir: '', durationSec: '', distanceM: '', done: true, prev: '95 kg × 5' },
        { id: 'ls_2', type: 'normal', weight: '1200', reps: '5,0', rpe: '', rir: '', durationSec: '', distanceM: '', done: false },
      ],
    },
  ],
};

describe('buildSnapshot', () => {
  it('converts to kg numbers and drops out-of-range values', () => {
    const s = buildSnapshot(session, 'lb', 3, 'active', 5);
    expect(s.sessionId).toBe(sessionIdFor(session.startedAt));
    expect(s.sessionId).toMatch(/^[a-z0-9_-]{1,40}$/);
    expect(s.rev).toBe(3);
    const [a, b] = s.exercises[0].sets;
    expect(a.weightKg).toBeCloseTo(45.36, 1);
    expect(a.prev).toBe('95 kg × 5');
    expect(b.weightKg).toBeNull(); // 1200 lb > 500 kg
    expect(b.reps).toBe(5);
    expect(b.prev).toBeNull();
    expect(b.rpe).toBeNull();
    expect(b.rir).toBeNull();
  });

  it('sends rir as an integer 0–4 only when set', () => {
    const withRir = {
      ...session,
      exercises: [{ ...session.exercises[0], sets: [{ ...session.exercises[0].sets[0], rir: '2' }, { ...session.exercises[0].sets[0], rir: '4' }] }],
    };
    const [a, b] = buildSnapshot(withRir, 'kg', 1, 'active', 5).exercises[0].sets;
    expect(a.rir).toBe(2);
    expect(b.rir).toBe(4);
  });
});

const sg = (p: Partial<Suggestion>): Suggestion => ({
  id: 'sg_a',
  sessionId: 'w_x',
  liveId: 'le_1',
  setId: null,
  weightKg: 42.5,
  reps: 8,
  note: '',
  createdAt: 1000,
  status: 'pending',
  ...p,
});

describe('suggestions', () => {
  it('formats with decimal comma and user unit', () => {
    expect(suggestionLabel({ weightKg: 42.5, reps: 8 }, 'kg')).toBe('42,5 kg × 8');
    expect(suggestionLabel({ weightKg: 100, reps: 5 }, 'lb')).toBe('220,5 lb × 5');
  });
  it('hides expired, removed, superseded and decided', () => {
    const now = 1000 + 60_000;
    const list = [
      sg({ id: 'old', createdAt: 500 }),
      sg({ id: 'new', createdAt: 900 }),
      sg({ id: 'gone', liveId: 'le_x' }),
      sg({ id: 'done', liveId: 'le_2', status: 'superseded' }),
      sg({ id: 'dec', liveId: 'le_3' }),
    ];
    const v = visibleSuggestions(list, ['le_1', 'le_2', 'le_3'], now, new Set(['dec']));
    expect(Object.keys(v)).toEqual(['le_1']);
    expect(v.le_1.id).toBe('new');
    expect(visibleSuggestions([sg({})], ['le_1'], 1000 + 15 * 60_000 + 1)).toEqual({});
  });
  it('accept targets hinted, then first undone set, else adds; never touches done', () => {
    const ex = session.exercises[0] as LiveExerciseLike;
    expect(acceptTarget(ex, sg({ setId: 'ls_2' }), 'kg')).toEqual({ setId: 'ls_2', patch: { weight: '42.5', reps: '8' } });
    expect(acceptTarget(ex, sg({ setId: 'ls_1' }), 'kg').setId).toBe('ls_2'); // ls_1 already done
    const allDone = { ...ex, sets: ex.sets.map((x) => ({ ...x, done: true })) };
    expect(acceptTarget(allDone, sg({}), 'kg').setId).toBeNull();
    const bw = { ...ex, inputType: 'reps_only' as const };
    expect(acceptTarget(bw, sg({}), 'kg').patch).toEqual({ reps: '8' });
  });
});

function memStore(): KeyValueStore & { value: string | null } {
  return {
    value: null,
    get() {
      return this.value;
    },
    set(v) {
      this.value = v;
    },
  };
}

describe('CoachOutbox', () => {
  const snap = (sid: number, rev: number) => buildSnapshot({ ...session, startedAt: sid }, 'kg', rev, 'active', 0);

  it('keeps one state per session and survives restart (offline)', async () => {
    const store = memStore();
    const offline = async (): Promise<HttpResult> => {
      throw new Error('offline');
    };
    const ob = new CoachOutbox(store, offline);
    ob.putSnapshot(snap(1, ob.nextRev()));
    ob.putSnapshot(snap(1, ob.nextRev()));
    const r = await ob.flush();
    expect(r).toEqual({ state: 'retry', delayMs: 2000, authError: false });
    const again = new CoachOutbox(store, offline);
    expect(Object.keys(again.pending.snapshots)).toHaveLength(1);
    expect(again.pending.snapshots[sessionIdFor(1)].rev).toBe(2);
    expect(again.nextRev()).toBe(3);
  });

  it('backs off 2→60 s and resets after success', async () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(backoffMs)).toEqual([2000, 4000, 8000, 16000, 32000, 60000, 60000]);
    let up = false;
    const ob = new CoachOutbox(memStore(), async () => {
      if (!up) throw new Error('x');
      return { status: 200, json: { suggestions: [] } };
    });
    ob.putSnapshot(snap(1, ob.nextRev()));
    expect((await ob.flush()) as { delayMs: number }).toMatchObject({ delayMs: 2000 });
    expect((await ob.flush()) as { delayMs: number }).toMatchObject({ delayMs: 4000 });
    up = true;
    expect(await ob.flush()).toEqual({ state: 'sent' });
    expect(ob.isEmpty()).toBe(true);
  });

  it('sends snapshots in rev order, then decisions; reports auth errors', async () => {
    const calls: string[] = [];
    let status = 200;
    const ob = new CoachOutbox(memStore(), async (m, p, body) => {
      calls.push(`${m} ${p} ${(body as { rev?: number }).rev ?? ''}`);
      return { status, json: {} };
    });
    ob.addDecision({ id: 'sg_1', decision: 'accepted', decidedAt: 1 });
    ob.putSnapshot(snap(2, ob.nextRev()));
    ob.putSnapshot(snap(1, ob.nextRev()));
    status = 401;
    expect(await ob.flush()).toMatchObject({ state: 'retry', authError: true });
    status = 200;
    calls.length = 0;
    await ob.flush();
    expect(calls).toEqual([
      `PUT /v1/sessions/${sessionIdFor(2)} 1`,
      `PUT /v1/sessions/${sessionIdFor(1)} 2`,
      'POST /v1/suggestions/sg_1/decision ',
    ]);
  });

  it('drops terminal errors; 409 triggers refresh; responses are forwarded', async () => {
    const conflicts: string[] = [];
    const responses: unknown[] = [];
    const ob = new CoachOutbox(
      memStore(),
      async (m) => (m === 'PUT' ? { status: 200, json: { suggestions: [1] } } : { status: 409, json: {} }),
      (_sid, json) => responses.push(json),
      (id) => conflicts.push(id)
    );
    ob.putSnapshot(snap(1, ob.nextRev()));
    ob.addDecision({ id: 'sg_1', decision: 'rejected', decidedAt: 1 });
    ob.addDecision({ id: 'sg_1', decision: 'rejected', decidedAt: 2 }); // no duplicate
    expect(ob.pending.decisions).toHaveLength(1);
    expect(await ob.flush()).toEqual({ state: 'sent' });
    expect(conflicts).toEqual(['sg_1']);
    expect(responses).toEqual([{ suggestions: [1] }]);
  });

  it('keeps a newer snapshot queued while an older one is in flight', async () => {
    let release!: () => void;
    const sent: number[] = [];
    const ob = new CoachOutbox(memStore(), async (_m, _p, body) => {
      sent.push((body as { rev: number }).rev);
      if (sent.length === 1) await new Promise<void>((r) => (release = r));
      return { status: 200, json: {} };
    });
    ob.putSnapshot(snap(1, ob.nextRev()));
    const p = ob.flush();
    await Promise.resolve();
    ob.putSnapshot(snap(1, ob.nextRev()));
    release();
    expect(await p).toEqual({ state: 'sent' });
    expect(sent).toEqual([1, 2]);
  });
});
