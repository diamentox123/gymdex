/**
 * Ustawienia dźwięku przerwy, których nie ma w tabeli `settings` (bez zmiany
 * schematu SQLite): piknięcia 3-2-1 i głośność. Zapis przez zustand persist
 * (localStorage na web, AsyncStorage natywnie). Przełącznik „Dźwięk końca
 * przerwy” zostaje w `settings.restSound`.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { draftStorage } from '@/lib/draft-storage';
import { clampVolume, DEFAULT_VOLUME } from '@/lib/sound-prefs';

interface SoundPrefsState {
  countdownBeeps: boolean;
  volume: number;
  setCountdownBeeps: (v: boolean) => void;
  setVolume: (v: number) => void;
}

export const SOUND_PREFS_KEY = 'panda-sound-prefs';

export const useSoundPrefs = create<SoundPrefsState>()(
  persist(
    (set) => ({
      countdownBeeps: false,
      volume: DEFAULT_VOLUME,
      setCountdownBeeps: (v) => set({ countdownBeeps: v }),
      setVolume: (v) => set({ volume: clampVolume(v) }),
    }),
    {
      name: SOUND_PREFS_KEY,
      version: 1,
      storage: createJSONStorage(() => draftStorage),
      partialize: (s) => ({ countdownBeeps: s.countdownBeeps, volume: s.volume }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SoundPrefsState>;
        return {
          ...current,
          countdownBeeps: p.countdownBeeps === true,
          volume: clampVolume(p.volume),
        };
      },
    },
  ),
);
