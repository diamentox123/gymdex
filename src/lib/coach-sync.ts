/**
 * Trener na żywo — stub natywny (Expo Go). Funkcja działa tylko w PWA:
 * zob. `coach-sync.web.ts`. API musi pozostać zgodne z wersją web.
 */
import type { CoachConfig, Suggestion } from './coach-core';

export type { CoachConfig, Suggestion } from './coach-core';
export const coachSupported = false;

export type ConnectionResult = 'ok' | 'badKey' | 'offline';

export function loopbackAllowed(): boolean {
  return false;
}
export function readCoachConfig(): Partial<CoachConfig> {
  return { url: '', key: '' };
}
export function saveCoachConfig(_c: Partial<CoachConfig>) {}
export function useCoachSuggestion(_liveId: string): Suggestion | null {
  return null;
}
export function useCoachConfigured(): boolean {
  return false;
}
export async function checkCoachConnection(_url: string, _key: string): Promise<ConnectionResult> {
  return 'offline';
}
export function startCoachSync() {}
export function decideSuggestion(_sg: Suggestion, _decision: 'accepted' | 'rejected') {}

// ---------- czat (tylko web) ----------
export type { ChatMessage, ChatOutboxItem, TrainerPresence } from './coach-core';
import type { ChatOutboxItem, ChatStore, TrainerPresence } from './coach-core';

export function setCoachChatOpen(_open: boolean) {}
export function refreshCoachChat() {}
export function sendCoachChat(_text: string): 'ok' | 'invalid' | 'full' {
  return 'invalid';
}
export function retryCoachChat(_clientId: string) {}
export function clearCoachChat() {}
const EMPTY = {
  store: { lastReadSeq: 0, messages: [] } as ChatStore,
  pending: [] as ChatOutboxItem[],
  trainer: null as TrainerPresence | null,
  open: false,
  rateLimited: false,
};
export function useCoachChat() {
  return EMPTY;
}
export function useCoachChatUnread(): number {
  return 0;
}
