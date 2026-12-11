import { beforeEach, describe, expect, it, vi } from 'vitest';

// Magazyn szkicu współdzielony między „uruchomieniami” (vi.resetModules = restart aplikacji).
const disk = vi.hoisted(() => new Map<string, string>());

vi.mock('@/lib/draft-storage', () => ({
  draftStorage: {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => void disk.set(k, v),
    removeItem: (k: string) => void disk.delete(k),
  },
}));
vi.mock('@/db/repo-exercises', () => ({
  getExercise: (id: string) => ({ id, name: `Ćwiczenie ${id}`, inputType: 'weight_reps' }),
}));
vi.mock('@/db/repo-workouts', () => ({ getLastPerformance: () => [] }));
vi.mock('@/db/repo-routines', () => ({ getRoutineFull: () => null }));
vi.mock('@/store/settings', () => ({ useSettings: { getState: () => ({ unit: () => 'kg' }) } }));

/** Świeży moduł store'u — jak po ponownym uruchomieniu aplikacji. */
async function launch() {
  vi.resetModules();
  return (await import('./workout')).useWorkout;
}

describe('szkic trwającego treningu', () => {
  beforeEach(() => disk.clear());

  it('trening przetrwa restart aplikacji (serie, wartości, ukończenie, przerwa)', async () => {
    let store = await launch();
    store.getState().startEmpty();
    store.getState().setName('Push');
    store.getState().addExercise('bench');
    const ex = store.getState().exercises[0];
    store.getState().updateSet(ex.id, ex.sets[0].id, { weight: '100', reps: '5' });
    store.getState().toggleSetDone(ex.id, ex.sets[0].id);
    store.getState().startRest(90, 'bench');
    const before = store.getState();

    store = await launch();
    const after = store.getState();
    expect(after.active).toBe(true);
    expect(after.name).toBe('Push');
    expect(after.startedAt).toBe(before.startedAt);
    expect(after.exercises).toEqual(before.exercises);
    expect(after.exercises[0].sets[0]).toMatchObject({ weight: '100', reps: '5', done: true });
    expect(after.rest).toEqual(before.rest);
    // Akcje dalej działają na przywróconym stanie.
    expect(after.completedSetCount()).toBe(1);
  });

  it('po anulowaniu treningu restart nie przywraca starej sesji', async () => {
    let store = await launch();
    store.getState().startEmpty();
    store.getState().addExercise('squat');
    store.getState().cancel();

    store = await launch();
    expect(store.getState().active).toBe(false);
    expect(store.getState().exercises).toEqual([]);
  });

  it('uszkodzony szkic nie blokuje startu', async () => {
    disk.set('panda-workout-draft', '{zepsute');
    const warn = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = await launch();
    expect(store.getState().active).toBe(false);
    warn.mockRestore();
  });
});
