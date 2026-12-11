import { describe, expect, it } from 'vitest';

import {
  CHAT_TTL_MS,
  CoachOutbox,
  chatLength,
  cleanChatInput,
  isValidChatText,
  lastSeqOf,
  loadChatStore,
  mergeChat,
  newClientId,
  parseChatResponse,
  redFlagHint,
  unreadCount,
  type ChatMessage,
  type KeyValueStore,
  type Transport,
} from './coach-core';

function memStore(): KeyValueStore {
  let v: string | null = null;
  return { get: () => v, set: (x) => void (v = x) };
}

const msg = (seq: number, from: 'user' | 'coach', text = `m${seq}`): ChatMessage => ({ seq, from, text, createdAt: seq });

/** Odbiornik wg API §7: idempotentny po clientId; `drop` = zapisz, ale „zgub” odpowiedź (błąd sieci). */
function fakeServer() {
  const thread: ChatMessage[] = [];
  let drop = 0;
  let online = true;
  const transport: Transport = async (method, path, body) => {
    expect(method).toBe('POST');
    expect(path).toBe('/v1/chat');
    const b = body as { clientId: string; text: string; sentAt: number; sessionId: string | null };
    expect(Object.keys(b).sort()).toEqual(['clientId', 'sentAt', 'sessionId', 'text']);
    if (!online) return { status: 503, json: { error: 'trainer_offline' } };
    const dup = thread.find((m) => m.clientId === b.clientId);
    const message = dup ?? { seq: thread.length + 1, from: 'user' as const, text: b.text, createdAt: 1, clientId: b.clientId };
    if (!dup) thread.push(message);
    if (drop > 0) {
      drop -= 1;
      throw new Error('network');
    }
    return { status: dup ? 200 : 201, json: { message, duplicate: !!dup, trainer: { online: true, seenAt: 1 } } };
  };
  return {
    thread,
    transport,
    dropNext: () => void (drop += 1),
    setOnline: (o: boolean) => void (online = o),
  };
}

describe('czat — outbox (K41)', () => {
  it('ponowienie po błędzie sieci z tym samym clientId nie tworzy drugiej wiadomości', async () => {
    const srv = fakeServer();
    const seen: number[] = [];
    const ob = new CoachOutbox(memStore(), srv.transport, undefined, undefined, (_i, status) => seen.push(status));
    srv.dropNext();
    ob.addChat('Za lekko', 'w_abc', 'cu_aaaaaaaaaaaaaaaa');
    const first = await ob.flush();
    expect(first.state).toBe('retry');
    expect(ob.pending.chat).toHaveLength(1);
    const second = await ob.flush();
    expect(second.state).toBe('sent');
    expect(srv.thread).toHaveLength(1);
    expect(srv.thread[0].clientId).toBe('cu_aaaaaaaaaaaaaaaa');
    expect(seen).toEqual([200]);
    expect(ob.pending.chat).toHaveLength(0);
  });

  it('503 trainer_offline: bez ponawiania, wiadomość oznaczona „offline”', async () => {
    const srv = fakeServer();
    srv.setOnline(false);
    const ob = new CoachOutbox(memStore(), srv.transport);
    ob.addChat('Słaby dzień', null, 'cu_bbbbbbbbbbbbbbbb');
    expect((await ob.flush()).state).toBe('sent');
    expect(ob.pending.chat[0].failed).toBe('offline');
    expect(ob.isEmpty()).toBe(true);
  });

  it('inne 5xx, 429, 401 → ponowienie; po 10 min → „Nie wysłano” i „Ponów” z tym samym clientId', async () => {
    let t = 1_000;
    let status = 429;
    const sent: string[] = [];
    const ob = new CoachOutbox(
      memStore(),
      async (_m, _p, body) => {
        sent.push((body as { clientId: string }).clientId);
        return { status, json: null };
      },
      undefined,
      undefined,
      undefined,
      () => t
    );
    ob.addChat('Co dalej?', null, 'cu_cccccccccccccccc');
    for (status of [429, 401, 500, 503]) expect((await ob.flush()).state).toBe('retry');
    t += CHAT_TTL_MS + 1;
    await ob.flush();
    expect(ob.pending.chat[0].failed).toBe('expired');
    status = 201;
    ob.retryChat('cu_cccccccccccccccc');
    expect(ob.pending.chat[0].failed).toBeUndefined();
    await ob.flush();
    expect(ob.pending.chat).toHaveLength(0);
    expect(new Set(sent)).toEqual(new Set(['cu_cccccccccccccccc']));
  });

  it('404 (odbiornik bez /v1/chat) → wiadomość czeka w kolejce i jest ponawiana, potem „expired”', async () => {
    let t = 1_000;
    const ob = new CoachOutbox(memStore(), async () => ({ status: 404, json: { error: 'not_found' } }), undefined, undefined, undefined, () => t);
    ob.addChat('Słaby dzień', null, 'cu_dddddddddddddddd');
    expect((await ob.flush()).state).toBe('retry');
    expect(ob.pending.chat[0].failed).toBeUndefined();
    t += CHAT_TTL_MS + 1;
    await ob.flush();
    expect(ob.pending.chat[0].failed).toBe('expired');
  });

  it('najwyżej 5 oczekujących; błąd końcowy (422) → „rejected”', async () => {
    const ob = new CoachOutbox(memStore(), async () => ({ status: 422, json: { error: 'invalid' } }));
    for (let i = 0; i < 5; i++) expect(ob.addChat(`m${i}`, null, `cu_${i}0000000`)).not.toBeNull();
    expect(ob.addChat('szósta', null, 'cu_60000000')).toBeNull();
    await ob.flush();
    expect(ob.pending.chat.every((x) => x.failed === 'rejected')).toBe(true);
    expect(ob.addChat('teraz można', null, 'cu_70000000')).not.toBeNull();
    expect(ob.pending.chat.length).toBeLessThanOrEqual(5);
    ob.clearChat();
    expect(ob.pending.chat).toEqual([]);
  });

  it('stara kolejka bez pola chat wczytuje się poprawnie', () => {
    const store = memStore();
    store.set(JSON.stringify({ rev: 3, snapshots: {}, decisions: [] }));
    expect(CoachOutbox.load(store).chat).toEqual([]);
  });
});

describe('czat — klient', () => {
  it('clientId: cu_ + 16 znaków base36, zgodny z regułą odbiornika', () => {
    const id = newClientId((n) => Uint8Array.from({ length: n }, (_, i) => i * 17));
    expect(id).toMatch(/^cu_[a-z0-9]{16}$/);
    expect(id).toMatch(/^cu_[a-z0-9]{8,40}$/);
  });

  it('długość w punktach kodowych, limit 280, znaki zakazane', () => {
    expect(chatLength('  💪💪 ')).toBe(2);
    expect(isValidChatText('   ')).toBe(false);
    expect(isValidChatText('x'.repeat(280))).toBe(true);
    expect(isValidChatText('x'.repeat(281))).toBe(false);
    expect(isValidChatText('a\nb')).toBe(true);
    expect(isValidChatText('a‮b')).toBe(false);
    expect(cleanChatInput('a\u0007b⁦c\nd')).toBe('abc\nd');
  });

  it('scalanie po seq, limit 50, nieprzeczytane tylko od trenera', () => {
    const merged = mergeChat([msg(1, 'user'), msg(2, 'coach')], [msg(2, 'coach'), msg(3, 'coach')]);
    expect(merged.map((m) => m.seq)).toEqual([1, 2, 3]);
    expect(lastSeqOf(merged)).toBe(3);
    expect(unreadCount({ lastReadSeq: 1, messages: merged })).toBe(2);
    expect(unreadCount({ lastReadSeq: 3, messages: merged })).toBe(0);
    const many = mergeChat([], Array.from({ length: 60 }, (_, i) => msg(i + 1, 'coach')));
    expect(many).toHaveLength(50);
    expect(many[0].seq).toBe(11);
  });

  it('localStorage: uszkodzony wpis → pusty stan', () => {
    expect(loadChatStore('{zepsute')).toEqual({ lastReadSeq: 0, messages: [] });
    expect(loadChatStore(JSON.stringify({ lastReadSeq: 2, messages: [msg(1, 'coach'), { seq: 'x' }] }))).toEqual({
      lastReadSeq: 2,
      messages: [msg(1, 'coach')],
    });
  });

  it('odpowiedź GET /v1/chat', () => {
    const r = parseChatResponse({ messages: [msg(2, 'coach'), msg(1, 'user')], lastSeq: 2, truncated: false, trainer: { online: true, seenAt: 5 } });
    expect(r?.messages.map((m) => m.seq)).toEqual([1, 2]);
    expect(r?.trainer).toEqual({ online: true, seenAt: 5 });
    expect(parseChatResponse({ error: 'x' })).toBeNull();
    expect(parseChatResponse({ messages: [] })?.trainer.online).toBe(false);
  });
});

describe('redFlagHint (K42)', () => {
  it.each(['boli mnie w klatce', 'Duszność', 'zawroty głowy', 'mdleję', 'kołatanie serca', 'ucisk w klatce piersiowej', 'chyba zemdlałem', 'nie mogę złapać tchu'])(
    'tak: %s',
    (t) => expect(redFlagHint(t)).toBe(true)
  );
  it.each(['boli mnie łokieć', 'za lekko', 'Za ciężko', 'Słaby dzień', 'mam mdłości', 'klata dziś super', 'Co dalej?'])('nie: %s', (t) =>
    expect(redFlagHint(t)).toBe(false)
  );
});
