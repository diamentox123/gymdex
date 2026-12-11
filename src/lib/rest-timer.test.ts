import { describe, expect, it } from 'vitest';
import { INITIAL_SIGNAL_STATE, remainingSeconds, stepRestSignals, STALE_DONE_MS } from './rest-timer';
import { clampVolume, DEFAULT_VOLUME, stepVolume } from './sound-prefs';

describe('remainingSeconds', () => {
  it('liczy ze znacznika czasu, zaokrągla w górę, nie schodzi poniżej 0', () => {
    expect(remainingSeconds(10_000, 7_001)).toBe(3);
    expect(remainingSeconds(10_000, 9_999)).toBe(1);
    expect(remainingSeconds(10_000, 10_000)).toBe(0);
    expect(remainingSeconds(10_000, 20_000)).toBe(0);
  });
});

describe('stepRestSignals', () => {
  const end = 100_000;

  it('piknięcia 3-2-1 po jednym na sekundę, tylko gdy włączone', () => {
    let st = INITIAL_SIGNAL_STATE;
    const beeps: number[] = [];
    for (let t = end - 4000; t <= end - 1; t += 250) {
      const r = stepRestSignals(st, end, t, true);
      st = r.state;
      if (r.beep) beeps.push(remainingSeconds(end, t));
    }
    expect(beeps).toEqual([3, 2, 1]);

    const off = stepRestSignals(INITIAL_SIGNAL_STATE, end, end - 2500, false);
    expect(off.beep).toBe(false);
  });

  it('koniec przerwy daje sygnał dokładnie raz', () => {
    const a = stepRestSignals(INITIAL_SIGNAL_STATE, end, end + 10, true);
    expect(a).toMatchObject({ done: true, audible: true, beep: false });
    const b = stepRestSignals(a.state, end, end + 300, true);
    expect(b.done).toBe(false);
  });

  it('po wybudzeniu: skok z 40 s do 0 nie piknie, a koniec gra', () => {
    const r = stepRestSignals(INITIAL_SIGNAL_STATE, end, end + 1000, true);
    expect(r).toMatchObject({ done: true, beep: false, audible: true });
  });

  it('po długim uśpieniu koniec jest cichy (nieaktualny), ale oznaczony', () => {
    const r = stepRestSignals(INITIAL_SIGNAL_STATE, end, end + STALE_DONE_MS + 1, false);
    expect(r).toMatchObject({ done: true, audible: false });
  });

  it('dodanie czasu w trakcie (nowy endsAt przy świeżym stanie) znów odlicza', () => {
    const r = stepRestSignals(INITIAL_SIGNAL_STATE, end + 15_000, end, true);
    expect(r).toMatchObject({ beep: false, done: false });
  });
});

describe('głośność', () => {
  it('clamp, krok 10% i wartość domyślna', () => {
    expect(clampVolume(2)).toBe(1);
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume('x')).toBe(DEFAULT_VOLUME);
    expect(stepVolume(0.7, 0.1)).toBe(0.8);
    expect(stepVolume(0.1, -0.2)).toBe(0);
    expect(stepVolume(0.9 + 0.1, 0.1)).toBe(1);
  });
});
