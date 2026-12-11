/**
 * Magazyn szkicu trwającego treningu — web/PWA: localStorage (synchroniczny,
 * więc zapis jest natychmiastowy, zanim iOS ubije aplikację w tle).
 * Tryb prywatny / brak miejsca: błędy połykamy, trening działa dalej w pamięci.
 */
import type { StateStorage } from 'zustand/middleware';

export const draftStorage: StateStorage = {
  getItem: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch (err) {
      console.warn('[workout] nie udało się zapisać szkicu treningu', err);
    }
  },
  removeItem: (key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      /* brak dostępu do localStorage */
    }
  },
};
