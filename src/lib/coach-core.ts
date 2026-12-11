/**
 * Trener na żywo — czysta logika wspólna (bez DOM i bez store'ów), testowana
 * w vitest: normalizacja klucza, walidacja adresu, snapshot sesji
 * (docs/coach-api.md §3), outbox z ponawianiem i wybór serii dla „Akceptuj".
 * Połączenie z aplikacją: `coach-sync.web.ts` (web), `coach-sync.ts` (stub).
 */
import { displayWeight, toKg } from './calc';
import { trimNumber } from './format';
import { fieldsForInputType } from './input-schema';
import type { InputType, SetType, Unit } from './types';

export const CONFIG_KEY = 'panda-coach-config';
export const OUTBOX_KEY = 'panda-coach-outbox';
export const REQUEST_TIMEOUT_MS = 8_000;
export const DEBOUNCE_MS = 2_000;
export const POLL_MS = 10_000;
export const SUGGESTION_TTL_MS = 15 * 60_000;

export interface CoachConfig {
  url: string;
  key: string;
}

/** Ten sam kształt co w odbiorniku (D-009): wielkie litery, bez spacji/myślników, O→0, I/L→1. */
export function normalizeKey(key: string): string {
  return String(key).toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

/** Klucz z gen-key: 28 znaków Crockford base32 (po normalizacji). */
export function isValidKey(key: string): boolean {
  return /^[0-9A-HJKMNP-TV-Z]{28}$/.test(normalizeKey(key));
}

/**
 * Adres PC → postać kanoniczna (bez końcowego „/") albo null.
 * Dozwolone tylko `https://<host>.ts.net:8443`; `allowLoopback` (strona
 * otwarta z localhost — testy lokalne) dopuszcza też `http://127.0.0.1:<port>`.
 */
export function normalizeUrl(url: string, allowLoopback = false): string | null {
  const u = url.trim().replace(/\/+$/, '').toLowerCase();
  if (/^https:\/\/([a-z0-9-]+\.)+ts\.net:8443$/.test(u)) return u;
  if (allowLoopback && /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(u)) return u;
  return null;
}

export function sessionIdFor(startedAt: number): string {
  return 'w_' + startedAt.toString(36);
}

// ---------- snapshot ----------

/** Minimalny kształt sesji ze store'u (bez zależności od zustand). */
export interface LiveSetLike {
  id: string;
  type: SetType;
  weight: string;
  reps: string;
  rpe: string;
  rir: string;
  durationSec: string;
  distanceM: string;
  done: boolean;
  prev?: string;
}
export interface LiveExerciseLike {
  id: string;
  exerciseId: string;
  name: string;
  inputType: InputType;
  restSeconds: number;
  notes: string;
  sets: LiveSetLike[];
}
export interface SessionLike {
  name: string;
  notes: string;
  startedAt: number;
  exercises: LiveExerciseLike[];
}

export interface SnapshotSet {
  setId: string;
  type: SetType;
  weightKg: number | null;
  reps: number | null;
  rpe: number | null;
  rir: number | null;
  durationSec: number | null;
  distanceM: number | null;
  done: boolean;
  prev: string | null;
}
export interface Snapshot {
  v: 1;
  sessionId: string;
  rev: number;
  status: 'active' | 'ended';
  name: string;
  startedAt: number;
  sentAt: number;
  notes: string;
  exercises: {
    liveId: string;
    exerciseId: string;
    name: string;
    inputType: string;
    restSeconds: number | null;
    notes: string;
    sets: SnapshotSet[];
  }[];
}

function num(s: string): number | null {
  if (!s) return null;
  const v = parseFloat(s.replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}
/** Liczba w zakresie albo null — wartość spoza zakresu nie może zablokować całego snapshotu (422). */
function inRange(v: number | null, min: number, max: number, integer = false): number | null {
  if (v == null) return null;
  const x = integer ? Math.round(v) : Math.round(v * 100) / 100;
  return x >= min && x <= max ? x : null;
}

export function buildSnapshot(
  s: SessionLike,
  unit: Unit,
  rev: number,
  status: 'active' | 'ended',
  now: number
): Snapshot {
  return {
    v: 1,
    sessionId: sessionIdFor(s.startedAt),
    rev,
    status,
    name: (s.name || 'Trening').slice(0, 80),
    startedAt: s.startedAt,
    sentAt: now,
    notes: (s.notes ?? '').slice(0, 500),
    exercises: s.exercises.slice(0, 30).map((e) => ({
      liveId: e.id,
      exerciseId: e.exerciseId.slice(0, 80),
      name: e.name.slice(0, 80),
      inputType: e.inputType.slice(0, 40),
      restSeconds: inRange(e.restSeconds, 0, 3600, true),
      notes: (e.notes ?? '').slice(0, 500),
      sets: e.sets.slice(0, 30).map((x) => {
        const w = num(x.weight);
        return {
          setId: x.id,
          type: x.type,
          weightKg: inRange(w == null ? null : toKg(w, unit), 0, 500),
          reps: inRange(num(x.reps), 0, 1000, true),
          rpe: inRange(num(x.rpe), 1, 10),
          rir: inRange(num(x.rir), 0, 10, true),
          durationSec: inRange(num(x.durationSec), 0, 86400),
          distanceM: inRange(num(x.distanceM), 0, 1e6),
          done: x.done,
          prev: x.prev ? x.prev.slice(0, 80) : null,
        };
      }),
    })),
  };
}

// ---------- propozycje ----------

export interface Suggestion {
  id: string;
  sessionId: string;
  liveId: string;
  setId: string | null;
  weightKg: number;
  reps: number;
  note: string;
  createdAt: number;
  status: string;
}

/** Karty do pokazania: oczekujące, świeże (< 15 min), istniejące ćwiczenie, najnowsza na ćwiczenie, bez już zdecydowanych. */
export function visibleSuggestions(
  list: Suggestion[],
  liveIds: string[],
  now: number,
  decided: ReadonlySet<string> = new Set()
): Record<string, Suggestion> {
  const out: Record<string, Suggestion> = {};
  for (const s of list) {
    if (s.status !== 'pending' || decided.has(s.id)) continue;
    if (now - s.createdAt > SUGGESTION_TTL_MS || !liveIds.includes(s.liveId)) continue;
    const cur = out[s.liveId];
    if (!cur || cur.createdAt < s.createdAt) out[s.liveId] = s;
  }
  return out;
}

/** Ciężar propozycji do wyświetlenia w jednostce użytkownika, z przecinkiem (pl-PL). */
export function suggestionLabel(s: Pick<Suggestion, 'weightKg' | 'reps'>, unit: Unit): string {
  return `${trimNumber(displayWeight(s.weightKg, unit), 1).replace('.', ',')} ${unit} × ${s.reps}`;
}

/**
 * „Akceptuj": seria docelowa i zmiana pól. Wskazana seria (jeśli istnieje i
 * nie jest odhaczona), inaczej pierwsza nieodhaczona; `setId: null` = dodać
 * nową serię. Nigdy nie zmienia `done`.
 */
export function acceptTarget(
  ex: LiveExerciseLike,
  s: Pick<Suggestion, 'setId' | 'weightKg' | 'reps'>,
  unit: Unit
): { setId: string | null; patch: { weight?: string; reps: string } } {
  const hinted = ex.sets.find((x) => x.id === s.setId && !x.done);
  const target = hinted ?? ex.sets.find((x) => !x.done) ?? null;
  const patch: { weight?: string; reps: string } = { reps: String(s.reps) };
  if (fieldsForInputType(ex.inputType).weight) patch.weight = trimNumber(displayWeight(s.weightKg, unit));
  return { setId: target ? target.id : null, patch };
}

// ---------- outbox ----------

export interface Decision {
  id: string;
  decision: 'accepted' | 'rejected';
  decidedAt: number;
}
export interface OutboxData {
  rev: number;
  /** Najwyżej 1 stan na sesję — nowszy zastępuje starszy. */
  snapshots: Record<string, Snapshot>;
  decisions: Decision[];
  /** Wiadomości czatu (API §7): oczekujące i nieudane (do dymka „Nie wysłano"). */
  chat: ChatOutboxItem[];
}
export interface KeyValueStore {
  get(): string | null;
  set(value: string): void;
}
export interface HttpResult {
  status: number;
  json: unknown;
}
/** Rzuca przy braku sieci / limicie czasu. */
export type Transport = (method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown) => Promise<HttpResult>;

export type FlushOutcome =
  | { state: 'idle' | 'sent' }
  | { state: 'retry'; delayMs: number; authError: boolean };

/** Kody, których ponowienie nic nie da — element wypada z kolejki (409 = stan końcowy, D-011). */
const TERMINAL = new Set([400, 404, 409, 413, 415, 422]);

export function backoffMs(attempt: number): number {
  return Math.min(60_000, 2_000 * 2 ** Math.max(0, attempt));
}

export class CoachOutbox {
  private data: OutboxData;
  private attempt = 0;
  private flushing: Promise<FlushOutcome> | null = null;

  constructor(
    private store: KeyValueStore,
    private send: Transport,
    private onResponse: (sessionId: string, json: unknown) => void = () => {},
    private onConflict: (id: string) => void = () => {},
    private onChat: (item: ChatOutboxItem, status: number, json: unknown) => void = () => {},
    private now: () => number = Date.now
  ) {
    this.data = CoachOutbox.load(store);
  }

  static load(store: KeyValueStore): OutboxData {
    try {
      const d = JSON.parse(store.get() ?? '') as OutboxData;
      if (d && typeof d.rev === 'number' && d.snapshots && Array.isArray(d.decisions)) {
        return { ...d, chat: Array.isArray(d.chat) ? d.chat : [] };
      }
    } catch {
      /* pusty albo uszkodzony — zaczynamy od nowa */
    }
    return { rev: 0, snapshots: {}, decisions: [], chat: [] };
  }

  private save() {
    try {
      this.store.set(JSON.stringify(this.data));
    } catch {
      /* brak miejsca / tryb prywatny — kolejka działa w pamięci */
    }
  }

  get pending(): OutboxData {
    return this.data;
  }

  nextRev(): number {
    this.data.rev += 1;
    this.save();
    return this.data.rev;
  }

  putSnapshot(s: Snapshot) {
    this.data.snapshots[s.sessionId] = s;
    this.save();
  }

  addDecision(d: Decision) {
    this.data.decisions = [...this.data.decisions.filter((x) => x.id !== d.id), d];
    this.save();
  }

  /**
   * Nowa wiadomość czatu: `clientId` nadany już teraz, przed pierwszą próbą (K41).
   * null = kolejka pełna (5 oczekujących). Nieudane wypadają od najstarszych.
   */
  addChat(text: string, sessionId: string | null, clientId: string): ChatOutboxItem | null {
    if (this.data.chat.filter((x) => !x.failed).length >= CHAT_OUTBOX_MAX) return null;
    const item: ChatOutboxItem = { kind: 'chat', clientId, text: text.trim(), sentAt: this.now(), sessionId };
    const chat = [...this.data.chat, item];
    while (chat.length > CHAT_OUTBOX_MAX) chat.splice(chat.findIndex((x) => x.failed), 1);
    this.data.chat = chat;
    this.save();
    return item;
  }

  /** „Ponów": ten sam `clientId` (idempotencja), nowy czas ważności. */
  retryChat(clientId: string) {
    this.data.chat = this.data.chat.map((x) =>
      x.clientId === clientId ? { kind: 'chat', clientId, text: x.text, sentAt: this.now(), sessionId: x.sessionId } : x
    );
    this.save();
  }

  clearChat() {
    this.data.chat = [];
    this.save();
  }

  isEmpty(): boolean {
    return (
      Object.keys(this.data.snapshots).length === 0 &&
      this.data.decisions.length === 0 &&
      !this.data.chat.some((x) => !x.failed)
    );
  }

  /** Wysyła wszystko po kolei (snapshoty rosnąco po rev, potem decyzje); przy błędzie przerywa i podaje odstęp ponowienia. */
  flush(): Promise<FlushOutcome> {
    this.flushing ??= this.run().finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private async run(): Promise<FlushOutcome> {
    if (this.isEmpty()) return { state: 'idle' };
    try {
      const snaps = Object.values(this.data.snapshots).sort((a, b) => a.rev - b.rev);
      for (const snap of snaps) {
        const res = await this.send('PUT', `/v1/sessions/${snap.sessionId}`, snap);
        if (!this.settle(res.status)) return this.retry(res.status);
        // Usuwamy tylko wysłany stan — nowszy, dodany w trakcie, czeka na swoją kolej.
        if (this.data.snapshots[snap.sessionId]?.rev === snap.rev) delete this.data.snapshots[snap.sessionId];
        this.save();
        if (res.status < 300) this.onResponse(snap.sessionId, res.json);
      }
      for (const d of [...this.data.decisions]) {
        const res = await this.send('POST', `/v1/suggestions/${d.id}/decision`, {
          decision: d.decision,
          decidedAt: d.decidedAt,
        });
        if (!this.settle(res.status)) return this.retry(res.status);
        this.data.decisions = this.data.decisions.filter((x) => x !== d);
        this.save();
        if (res.status === 409) this.onConflict(d.id);
      }
      for (const item of this.data.chat.filter((x) => !x.failed)) {
        if (this.now() - item.sentAt > CHAT_TTL_MS) {
          this.failChat(item, 'expired');
          continue;
        }
        const { kind: _kind, failed: _failed, ...body } = item;
        const res = await this.send('POST', '/v1/chat', body);
        const offline = res.status === 503 && (res.json as { error?: string } | null)?.error === 'trainer_offline';
        // 404 = odbiornik bez trasy czatu (starsza wersja na PC) — wiadomość czeka w kolejce do TTL.
        const missing = res.status === 404;
        if (offline) this.failChat(item, 'offline');
        else if (res.status >= 200 && res.status < 300) {
          this.data.chat = this.data.chat.filter((x) => x.clientId !== item.clientId);
          this.save();
        } else if (TERMINAL.has(res.status) && !missing) this.failChat(item, 'rejected');
        this.onChat(item, res.status, res.json);
        // Sieć, 401, 403, 404, 429, 5xx (poza trainer_offline) → ponowienie z tym samym clientId.
        if (!offline && (missing || !this.settle(res.status))) return this.retry(res.status);
      }
    } catch {
      return this.retry(0);
    }
    this.attempt = 0;
    return this.isEmpty() ? { state: 'sent' } : this.run();
  }

  private failChat(item: ChatOutboxItem, failed: ChatFailure) {
    this.data.chat = this.data.chat.map((x) => (x.clientId === item.clientId ? { ...x, failed } : x));
    this.save();
  }

  /** true = element zamknięty (2xx albo błąd końcowy). */
  private settle(status: number): boolean {
    return (status >= 200 && status < 300) || TERMINAL.has(status);
  }

  private retry(status: number): FlushOutcome {
    const delayMs = backoffMs(this.attempt);
    this.attempt += 1;
    return { state: 'retry', delayMs, authError: status === 401 || status === 403 };
  }
}

// ---------- czat (API §7, D-016) ----------

export const CHAT_KEY = 'panda-coach-chat';
export const CHAT_MAX_LEN = 280;
export const CHAT_KEEP = 50;
export const CHAT_OUTBOX_MAX = 5;
export const CHAT_TTL_MS = 10 * 60_000;
export const CHAT_OPEN_POLL_MS = 3_000;

export interface ChatMessage {
  seq: number;
  from: 'user' | 'coach';
  text: string;
  createdAt: number;
  clientId?: string;
  sessionId?: string | null;
  replyTo?: number;
}
export type ChatFailure = 'offline' | 'expired' | 'rejected';
export interface ChatOutboxItem {
  kind: 'chat';
  clientId: string;
  text: string;
  sentAt: number;
  sessionId: string | null;
  failed?: ChatFailure;
}
export interface ChatStore {
  lastReadSeq: number;
  messages: ChatMessage[];
}
export interface TrainerPresence {
  online: boolean;
  seenAt: number | null;
}

/** `cu_` + 16 znaków base36 z kryptograficznego RNG (API §7). */
export function newClientId(random: (n: number) => Uint8Array): string {
  return 'cu_' + Array.from(random(16), (b) => (b % 36).toString(36)).join('');
}

/** Znaki odrzucane przez odbiornik: C0 poza \n, DEL, bidi U+202A–202E i U+2066–2069. */
// eslint-disable-next-line no-control-regex
const FORBIDDEN = /[\u0000-\u0009\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/;

/** Długość w punktach kodowych (jak w odbiorniku), po `trim`. */
export function chatLength(text: string): number {
  return [...text.trim()].length;
}

export function isValidChatText(text: string): boolean {
  const n = chatLength(text);
  return n >= 1 && n <= CHAT_MAX_LEN && !FORBIDDEN.test(text.trim());
}

/** Wklejony tekst bez znaków, których odbiornik i tak nie przyjmie. */
export function cleanChatInput(text: string): string {
  return text.replace(new RegExp(FORBIDDEN.source, 'g'), '');
}

const RED_FLAGS = [
  /klat(ce|k)/, // ból / ucisk w klatce
  /duszn|dusz[eę] si/,
  /zawrot/,
  /\b(o|ze)?mdl/, // mdleję, omdlenie, zemdlałem (nie „mdłości")
  /ko[lł]atani/,
  /(brak|z[lł]apa[cć]) (tchu|oddechu)/,
  /ciemno przed oczami/,
];

/** Objaw alarmowy w tekście użytkownika → lokalna ramka „112" (K42), niezależnie od trenera. */
export function redFlagHint(text: string): boolean {
  const t = text.toLowerCase();
  return RED_FLAGS.some((r) => r.test(t));
}

/** Scala wątek po `seq` (bez duplikatów, rosnąco), zostawia najnowsze `keep`. */
export function mergeChat(current: ChatMessage[], incoming: ChatMessage[], keep = CHAT_KEEP): ChatMessage[] {
  const bySeq = new Map<number, ChatMessage>();
  for (const m of [...current, ...incoming]) {
    if (m && Number.isInteger(m.seq) && typeof m.text === 'string' && (m.from === 'user' || m.from === 'coach')) bySeq.set(m.seq, m);
  }
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq).slice(-keep);
}

export function lastSeqOf(messages: ChatMessage[]): number {
  return messages.reduce((n, m) => Math.max(n, m.seq), 0);
}

/** Nieprzeczytane = wiadomości trenera z `seq` > `lastReadSeq` (K39). */
export function unreadCount(store: ChatStore): number {
  return store.messages.filter((m) => m.from === 'coach' && m.seq > store.lastReadSeq).length;
}

export function loadChatStore(raw: string | null): ChatStore {
  try {
    const d = JSON.parse(raw ?? '') as ChatStore;
    if (d && Number.isInteger(d.lastReadSeq) && Array.isArray(d.messages)) {
      return { lastReadSeq: d.lastReadSeq, messages: mergeChat([], d.messages) };
    }
  } catch {
    /* pusty albo uszkodzony */
  }
  return { lastReadSeq: 0, messages: [] };
}

/** Odpowiedź `GET /v1/chat` → wiadomości i obecność trenera (null = kształt nieznany). */
export function parseChatResponse(json: unknown): { messages: ChatMessage[]; trainer: TrainerPresence } | null {
  const j = json as { messages?: unknown; trainer?: { online?: unknown; seenAt?: unknown } } | null;
  if (!j || !Array.isArray(j.messages)) return null;
  return {
    messages: mergeChat([], j.messages as ChatMessage[]),
    trainer: {
      online: j.trainer?.online === true,
      seenAt: typeof j.trainer?.seenAt === 'number' ? j.trainer.seenAt : null,
    },
  };
}
