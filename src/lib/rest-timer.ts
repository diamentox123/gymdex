/**
 * Czysta logika sygnałów timera przerwy. Czas zawsze liczony ze znacznika
 * `endsAt` (nie z licznika setInterval), więc po wybudzeniu aplikacji iOS
 * stan jest od razu prawidłowy.
 */

/** Spóźnienie (ms), po którym sygnał końca jest już nieaktualny i nie gra. */
export const STALE_DONE_MS = 5000;

export interface RestSignalState {
  /** Ostatnia sekunda, dla której zagrano piknięcie (−1 = żadna). */
  beeped: number;
  done: boolean;
}

export const INITIAL_SIGNAL_STATE: RestSignalState = { beeped: -1, done: false };

export function remainingSeconds(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export interface RestSignals {
  state: RestSignalState;
  /** Piknięcie 3-2-1 (tylko gdy włączone w ustawieniach). */
  beep: boolean;
  /** Koniec przerwy — pierwszy raz. */
  done: boolean;
  /** Czy sygnał końca ma zagrać (nie, gdy aplikacja obudziła się długo po czasie). */
  audible: boolean;
}

export function stepRestSignals(
  state: RestSignalState,
  endsAt: number,
  now: number,
  countdownBeeps: boolean,
): RestSignals {
  const remaining = remainingSeconds(endsAt, now);
  if (remaining === 0) {
    if (state.done) return { state, beep: false, done: false, audible: false };
    return {
      state: { ...state, done: true },
      beep: false,
      done: true,
      audible: now - endsAt <= STALE_DONE_MS,
    };
  }
  if (countdownBeeps && remaining <= 3 && state.beeped !== remaining) {
    return { state: { ...state, beeped: remaining }, beep: true, done: false, audible: false };
  }
  return { state, beep: false, done: false, audible: false };
}
