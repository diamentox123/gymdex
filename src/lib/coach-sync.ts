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
