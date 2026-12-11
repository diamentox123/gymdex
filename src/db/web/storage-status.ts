/**
 * Stan trwałego zapisu bazy (web/PWA) widoczny w UI: błąd odczytu przy
 * starcie, nieudany zapis do IndexedDB, wynik `navigator.storage.persist()`.
 * Natywnie nikt go nie zmienia, więc zostaje „wszystko w porządku”.
 */
import { useSyncExternalStore } from 'react';

export interface StorageStatus {
  /** Odczyt bazy z IndexedDB się nie udał — autozapis wyłączony, żeby nie nadpisać danych. */
  loadFailed: boolean;
  /** Ostatni zapis do IndexedDB się nie udał (zmiany czekają na ponowienie). */
  saveFailed: boolean;
  /** Wynik `navigator.storage.persist()`; null = nie dotyczy / jeszcze nie wiadomo. */
  persisted: boolean | null;
}

let status: StorageStatus = { loadFailed: false, saveFailed: false, persisted: null };
const listeners = new Set<() => void>();

export function getStorageStatus(): StorageStatus {
  return status;
}

export function setStorageStatus(patch: Partial<StorageStatus>): void {
  const next = { ...status, ...patch };
  if ((Object.keys(next) as (keyof StorageStatus)[]).every((k) => next[k] === status[k])) return;
  status = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStorageStatus(): StorageStatus {
  return useSyncExternalStore(subscribe, getStorageStatus, getStorageStatus);
}
