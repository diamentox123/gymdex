/**
 * Czysta geometria wykresów: wszystko musi się zmieścić w szerokości karty
 * (gifted-charts dokłada szerokość osi Y do `width`, więc liczymy ją sami).
 */

/** Szerokość kolumny etykiet osi Y (px). */
export const Y_AXIS_WIDTH = 34;
/** Minimalny odstęp między środkami etykiet osi X (px), np. „22.12”. */
export const X_LABEL_WIDTH = 40;

/** Krótki zapis liczby na osi: 950 → „950”, 5350 → „5,4k”, 12000 → „12k”, 1 250 000 → „1,3M”. */
export function shortAxisNumber(value: number): string {
  const abs = Math.abs(value);
  const fmt = (n: number, unit: string) =>
    `${n >= 10 ? Math.round(n) : Number(n.toFixed(1))}`.replace('.', ',') + unit;
  if (abs >= 1e6) return (value < 0 ? '-' : '') + fmt(abs / 1e6, 'M');
  if (abs >= 1e3) return (value < 0 ? '-' : '') + fmt(abs / 1e3, 'k');
  return String(Math.round(value));
}

/** Rozstaw punktów wykresu liniowego, żeby n punktów zmieściło się w obszarze `plotWidth`. */
export function lineSpacing(plotWidth: number, points: number, edge: number): number {
  return points < 2 ? plotWidth : Math.max(1, (plotWidth - edge * 2) / (points - 1));
}

/**
 * Co który punkt dostaje etykietę X, żeby etykiety się nie nakładały.
 * Liczone od końca — najnowsza data jest zawsze podpisana.
 */
export function labelStep(spacing: number, minGap = X_LABEL_WIDTH): number {
  return Math.max(1, Math.ceil(minGap / spacing));
}

export function showLabelAt(index: number, points: number, step: number): boolean {
  return (points - 1 - index) % step === 0;
}

/**
 * Szerokość słupka, żeby n słupków zmieściło się w `plotWidth`; poniżej
 * `minBar` wykres przewija się poziomo (scrollable = true).
 */
export function barLayout(plotWidth: number, bars: number, gap: number, minBar = 18, maxBar = 40) {
  const fit = (plotWidth - gap * (bars + 1)) / Math.max(1, bars);
  const barWidth = Math.max(minBar, Math.min(maxBar, Math.floor(fit)));
  return { barWidth, scrollable: fit < minBar };
}
