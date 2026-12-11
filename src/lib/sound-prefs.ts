/** Głośność sygnałów przerwy: 0–1, krok 10%, domyślnie 70%. */
export const DEFAULT_VOLUME = 0.7;

export function clampVolume(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : DEFAULT_VOLUME;
  return Math.round(Math.min(1, Math.max(0, n)) * 10) / 10;
}

export function stepVolume(v: number, delta: number): number {
  return clampVolume(v + delta);
}
