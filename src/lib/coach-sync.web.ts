/**
 * Trener na żywo — web/PWA (D-006, D-008). Wysyła snapshot trwającego treningu
 * do odbiornika na PC (outbox w localStorage, ponawianie), co 10 s pyta o
 * propozycje i obsługuje „Akceptuj"/„Odrzuć". Bez konfiguracji nic nie robi.
 * Natywnie: stub `coach-sync.ts`.
 */
import { create } from 'zustand';

import { useSettings } from '@/store/settings';
import { useWorkout, type LiveExercise } from '@/store/workout';

import {
  acceptTarget,
  buildSnapshot,
  CoachOutbox,
  CONFIG_KEY,
  DEBOUNCE_MS,
  normalizeKey,
  normalizeUrl,
  OUTBOX_KEY,
  POLL_MS,
  REQUEST_TIMEOUT_MS,
  sessionIdFor,
  visibleSuggestions,
  type CoachConfig,
  type HttpResult,
  type SessionLike,
  type Suggestion,
  type Transport,
} from './coach-core';

export type { CoachConfig, Suggestion } from './coach-core';
export const coachSupported = true;

export type ConnectionResult = 'ok' | 'badKey' | 'offline';

// ---------- konfiguracja ----------

function lsGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function lsSet(key: string, value: string | null) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* tryb prywatny / brak miejsca */
  }
}

/** Adresy http://localhost dopuszczamy tylko, gdy sama aplikacja działa z localhost (testy lokalne). */
export function loopbackAllowed(): boolean {
  try {
    return ['localhost', '127.0.0.1'].includes(location.hostname);
  } catch {
    return false;
  }
}

export function readCoachConfig(): Partial<CoachConfig> {
  try {
    const c = JSON.parse(lsGet(CONFIG_KEY) ?? '{}') as Partial<CoachConfig>;
    return { url: typeof c.url === 'string' ? c.url : '', key: typeof c.key === 'string' ? c.key : '' };
  } catch {
    return { url: '', key: '' };
  }
}

/** Pełna, poprawna konfiguracja albo null (wtedy moduł jest wyłączony). */
function activeConfig(): CoachConfig | null {
  const c = readCoachConfig();
  const url = normalizeUrl(c.url ?? '', loopbackAllowed());
  return url && c.key ? { url, key: normalizeKey(c.key) } : null;
}

export function saveCoachConfig(c: Partial<CoachConfig>) {
  lsSet(CONFIG_KEY, JSON.stringify({ url: c.url ?? '', key: c.key ?? '' }));
  useCoach.setState({ configured: activeConfig() != null });
  kick();
}

// ---------- stan propozycji ----------

interface CoachState {
  configured: boolean;
  sessionId: string | null;
  suggestions: Suggestion[];
  decided: Set<string>;
  now: number;
}

const useCoach = create<CoachState>(() => ({
  configured: false,
  sessionId: null,
  suggestions: [],
  decided: new Set(),
  now: Date.now(),
}));

function setSuggestions(sessionId: string, json: unknown) {
  const list = (json as { suggestions?: unknown })?.suggestions;
  if (!Array.isArray(list) || useCoach.getState().sessionId !== sessionId) return;
  useCoach.setState({
    suggestions: (list as Suggestion[]).filter((s) => s && s.sessionId === sessionId),
    now: Date.now(),
  });
}

/** Propozycja do pokazania pod danym ćwiczeniem (albo null). */
export function useCoachSuggestion(liveId: string): Suggestion | null {
  return useCoach((s) => visibleSuggestions(s.suggestions, [liveId], s.now, s.decided)[liveId] ?? null);
}

export function useCoachConfigured(): boolean {
  return useCoach((s) => s.configured);
}

// ---------- transport ----------

async function request(cfg: CoachConfig, method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown): Promise<HttpResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(cfg.url + path, {
      method,
      headers: {
        Authorization: `Bearer ${cfg.key}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
      cache: 'no-store',
      credentials: 'omit',
    });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      /* puste albo nie-JSON */
    }
    return { status: res.status, json };
  } finally {
    clearTimeout(timer);
  }
}

const transport: Transport = (method, path, body) => {
  const cfg = activeConfig();
  if (!cfg) return Promise.reject(new Error('not configured'));
  return request(cfg, method, path, body);
};

/** „Sprawdź połączenie" dla podanych (jeszcze niezapisanych) wartości. */
export async function checkCoachConnection(url: string, key: string): Promise<ConnectionResult> {
  const u = normalizeUrl(url, loopbackAllowed());
  if (!u || !key) return 'offline';
  try {
    const res = await request({ url: u, key: normalizeKey(key) }, 'GET', '/v1/health');
    if (res.status === 200 && (res.json as { ok?: boolean })?.ok) return 'ok';
    return res.status === 401 ? 'badKey' : 'offline';
  } catch {
    return 'offline';
  }
}

// ---------- outbox i pętla ----------

let outbox: CoachOutbox | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let started = false;

function visible(): boolean {
  try {
    return document.visibilityState !== 'hidden';
  } catch {
    return true;
  }
}

async function flush() {
  if (!outbox || !activeConfig() || !visible()) return;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  const r = await outbox.flush();
  if (r.state === 'retry') retryTimer = setTimeout(() => void flush(), r.delayMs);
}

function kick() {
  void flush();
}

function sessionOf(): SessionLike {
  const w = useWorkout.getState();
  return { name: w.name, notes: w.notes, startedAt: w.startedAt ?? 0, exercises: w.exercises };
}

function enqueueSnapshot(s: SessionLike, status: 'active' | 'ended') {
  if (!outbox || !activeConfig() || !s.startedAt) return;
  outbox.putSnapshot(buildSnapshot(s, useSettings.getState().unit(), outbox.nextRev(), status, Date.now()));
  kick();
}

function scheduleSnapshot() {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    if (useWorkout.getState().active) enqueueSnapshot(sessionOf(), 'active');
  }, DEBOUNCE_MS);
}

async function poll() {
  const w = useWorkout.getState();
  useCoach.setState({ now: Date.now() });
  const cfg = activeConfig();
  if (!w.active || !cfg || !visible()) return;
  if (!w.startedAt) return;
  const sid = sessionIdFor(w.startedAt);
  try {
    const res = await request(cfg, 'GET', `/v1/sessions/${sid}/suggestions`);
    if (res.status === 200) setSuggestions(sid, res.json);
  } catch {
    /* brak połączenia — spróbujemy przy następnym cyklu */
  }
}

/** Uruchamia synchronizację (idempotentne). Wołane raz z `_layout`. */
export function startCoachSync() {
  if (started || typeof window === 'undefined') return;
  started = true;
  outbox = new CoachOutbox(
    { get: () => lsGet(OUTBOX_KEY), set: (v) => lsSet(OUTBOX_KEY, v) },
    transport,
    setSuggestions,
    () => void poll() // 409: decyzja już zapadła inaczej — odśwież stan (D-011)
  );
  const w0 = useWorkout.getState();
  useCoach.setState({
    configured: activeConfig() != null,
    sessionId: w0.active && w0.startedAt ? sessionIdFor(w0.startedAt) : null,
    decided: new Set(outbox.pending.decisions.map((d) => d.id)),
  });

  useWorkout.subscribe((s, prev) => {
    if (prev.active && (!s.active || s.startedAt !== prev.startedAt)) {
      // Koniec treningu (zapis albo odrzucenie): ostatni stan od razu, karty znikają.
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = null;
      enqueueSnapshot({ name: prev.name, notes: prev.notes, startedAt: prev.startedAt ?? 0, exercises: prev.exercises }, 'ended');
      useCoach.setState({ sessionId: null, suggestions: [] });
    }
    if (s.active && (!prev.active || s.startedAt !== prev.startedAt)) {
      useCoach.setState({ sessionId: s.startedAt ? sessionIdFor(s.startedAt) : null, suggestions: [] });
      scheduleSnapshot();
    } else if (s.active && (s.exercises !== prev.exercises || s.name !== prev.name || s.notes !== prev.notes)) {
      scheduleSnapshot();
    }
  });

  window.addEventListener('online', kick);
  document.addEventListener('visibilitychange', () => {
    if (!visible()) return;
    kick();
    void poll();
  });
  setInterval(() => void poll(), POLL_MS);

  if (w0.active) scheduleSnapshot();
  kick();
}

/** „Akceptuj" wpisuje kg i powtórzenia (bez odhaczania), „Odrzuć" nic nie zmienia; decyzja idzie przez outbox. */
export function decideSuggestion(sg: Suggestion, decision: 'accepted' | 'rejected') {
  if (decision === 'accepted') {
    const w = useWorkout.getState();
    const ex = w.exercises.find((e: LiveExercise) => e.id === sg.liveId);
    if (ex) {
      const { setId, patch } = acceptTarget(ex, sg, useSettings.getState().unit());
      let target = setId;
      if (!target) {
        w.addSet(ex.id);
        const added = useWorkout.getState().exercises.find((e) => e.id === ex.id)?.sets.at(-1);
        target = added?.id ?? null;
      }
      if (target) useWorkout.getState().updateSet(ex.id, target, patch);
    }
  }
  const decided = new Set(useCoach.getState().decided);
  decided.add(sg.id);
  useCoach.setState({ decided });
  outbox?.addDecision({ id: sg.id, decision, decidedAt: Date.now() });
  kick();
}
