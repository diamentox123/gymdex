import { beforeEach, describe, expect, it, vi } from 'vitest';

const disk = vi.hoisted(() => new Map<string, string>());
vi.mock('@/lib/draft-storage', () => ({
  draftStorage: {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => void disk.set(k, v),
    removeItem: (k: string) => void disk.delete(k),
  },
}));

async function launch() {
  vi.resetModules();
  return (await import('./sound-prefs')).useSoundPrefs;
}

describe('ustawienia dźwięku przerwy', () => {
  beforeEach(() => disk.clear());

  it('domyślnie: piknięcia wyłączone, głośność 70%', async () => {
    const s = (await launch()).getState();
    expect(s.countdownBeeps).toBe(false);
    expect(s.volume).toBe(0.7);
  });

  it('zmiany przetrwają restart, głośność jest przycinana', async () => {
    let store = await launch();
    store.getState().setCountdownBeeps(true);
    store.getState().setVolume(5);
    expect(store.getState().volume).toBe(1);
    store.getState().setVolume(0.3);
    store = await launch();
    expect(store.getState()).toMatchObject({ countdownBeeps: true, volume: 0.3 });
  });

  it('uszkodzony zapis wraca do wartości domyślnych', async () => {
    disk.set('panda-sound-prefs', JSON.stringify({ state: { countdownBeeps: 'x', volume: 'y' }, version: 1 }));
    const s = (await launch()).getState();
    expect(s).toMatchObject({ countdownBeeps: false, volume: 0.7 });
  });
});
