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
  CHAT_KEY,
  CHAT_OPEN_POLL_MS,
  isValidChatText,
  lastSeqOf,
  loadChatStore,
  mergeChat,
  newClientId,
  parseChatResponse,
  unreadCount,
  type ChatMessage,
  type ChatOutboxItem,
  type ChatStore,
  type TrainerPresence,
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

export type { ChatMessage, ChatOutboxItem, CoachConfig, Suggestion, TrainerPresence } from './coach-core';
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
  syncPending();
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
  void pollChat();
}

/** Uruchamia synchronizację (idempotentne). Wołane raz z `_layout`. */
export function startCoachSync() {
  if (started || typeof window === 'undefined') return;
  started = true;
  outbox = new CoachOutbox(
    { get: () => lsGet(OUTBOX_KEY), set: (v) => lsSet(OUTBOX_KEY, v) },
    transport,
    setSuggestions,
    () => void poll(), // 409: decyzja już zapadła inaczej — odśwież stan (D-011)
    onChatResult
  );
  useChat.setState({ store: loadChatStore(lsGet(CHAT_KEY)), pending: [...outbox.pending.chat] });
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

// ---------- czat z trenerem (K39–K42, API §7) ----------

interface ChatState {
  store: ChatStore;
  pending: ChatOutboxItem[];
  trainer: TrainerPresence | null;
  open: boolean;
  rateLimited: boolean;
}

const useChat = create<ChatState>(() => ({
  store: { lastReadSeq: 0, messages: [] },
  pending: [],
  trainer: null,
  open: false,
  rateLimited: false,
}));

function setChatStore(messages: ChatMessage[]) {
  const { store, open } = useChat.getState();
  const next: ChatStore = {
    messages,
    // Otwarty arkusz = wszystko przeczytane (licznik zeruje się przy otwarciu).
    lastReadSeq: open ? Math.max(store.lastReadSeq, lastSeqOf(messages)) : store.lastReadSeq,
  };
  useChat.setState({ store: next });
  lsSet(CHAT_KEY, JSON.stringify(next));
}

function syncPending() {
  if (outbox) useChat.setState({ pending: [...outbox.pending.chat] });
}

function onChatResult(_item: ChatOutboxItem, status: number, json: unknown) {
  const j = json as { message?: ChatMessage; trainer?: TrainerPresence; error?: string } | null;
  if (status >= 200 && status < 300 && j?.message) {
    setChatStore(mergeChat(useChat.getState().store.messages, [j.message]));
  }
  // „online” pokazuje wyłącznie GET /v1/chat z trainer.online === true; POST może tylko zgasić obecność.
  if (j?.trainer?.online === false) useChat.setState({ trainer: j.trainer });
  if (status === 404) useChat.setState({ trainer: null });
  if (status === 503 && j?.error === 'trainer_offline') {
    useChat.setState({ trainer: { online: false, seenAt: useChat.getState().trainer?.seenAt ?? null } });
  }
  useChat.setState({ rateLimited: status === 429 });
  syncPending();
}

let chatInFlight = false;

/** `GET /v1/chat?since=` — dociąga nowe wiadomości i obecność trenera. */
async function pollChat() {
  const cfg = activeConfig();
  if (!cfg || !visible() || chatInFlight) return;
  chatInFlight = true;
  try {
    for (let i = 0; i < 5; i++) {
      const since = lastSeqOf(useChat.getState().store.messages);
      const res = await request(cfg, 'GET', `/v1/chat?since=${since}`);
      const parsed = res.status === 200 ? parseChatResponse(res.json) : null;
      // 404 (odbiornik bez czatu), 401, 5xx, zła odpowiedź → czat niedostępny, nie „online”.
      if (!parsed) {
        if (res.status !== 429) useChat.setState({ trainer: null });
        return;
      }
      useChat.setState({ trainer: parsed.trainer });
      if (parsed.messages.length) setChatStore(mergeChat(useChat.getState().store.messages, parsed.messages));
      if (!(res.json as { truncated?: boolean }).truncated) return;
    }
  } catch {
    useChat.setState({ trainer: null }); // brak połączenia → czat niedostępny; następny cykl
  } finally {
    chatInFlight = false;
  }
}

let openTimer: ReturnType<typeof setInterval> | null = null;

/** Otwiera/zamyka arkusz: przy otwarciu zeruje licznik i pyta co 3 s. */
export function setCoachChatOpen(open: boolean) {
  useChat.setState({ open });
  if (openTimer) clearInterval(openTimer);
  openTimer = null;
  if (open) {
    setChatStore(useChat.getState().store.messages);
    void pollChat();
    openTimer = setInterval(() => void pollChat(), CHAT_OPEN_POLL_MS);
  }
}

/** Jedno pobranie (Profil bez treningu: przy wejściu). */
export function refreshCoachChat() {
  void pollChat();
}

/** 'ok' | 'invalid' (pusty, >280, niedozwolone znaki) | 'full' (5 w kolejce). */
export function sendCoachChat(text: string): 'ok' | 'invalid' | 'full' {
  if (!outbox || !isValidChatText(text)) return 'invalid';
  const w = useWorkout.getState();
  const sessionId = w.active && w.startedAt ? sessionIdFor(w.startedAt) : null;
  const clientId = newClientId((n) => crypto.getRandomValues(new Uint8Array(n)));
  if (!outbox.addChat(text, sessionId, clientId)) return 'full';
  syncPending();
  kick();
  return 'ok';
}

export function retryCoachChat(clientId: string) {
  outbox?.retryChat(clientId);
  syncPending();
  kick();
}

/** „Usuń klucz": wątek i niewysłane wiadomości znikają z urządzenia. */
export function clearCoachChat() {
  outbox?.clearChat();
  lsSet(CHAT_KEY, null);
  useChat.setState({ store: { lastReadSeq: 0, messages: [] }, pending: [], trainer: null, rateLimited: false });
}

export function useCoachChat() {
  return useChat();
}

export function useCoachChatUnread(): number {
  return useChat((s) => unreadCount(s.store));
}
