import { describe, expect, it } from 'vitest';
import { barLayout, labelStep, lineSpacing, shortAxisNumber, showLabelAt } from './chart-layout';

describe('chart-layout', () => {
  it('shortAxisNumber keeps axis labels short', () => {
    expect(shortAxisNumber(950)).toBe('950');
    expect(shortAxisNumber(5400)).toBe('5,4k');
    expect(shortAxisNumber(4012.5)).toBe('4k');
    expect(shortAxisNumber(12000)).toBe('12k');
    expect(shortAxisNumber(1_250_000)).toBe('1,3M');
    expect(shortAxisNumber(0)).toBe('0');
  });

  it('line points fit the plot width', () => {
    const s = lineSpacing(290, 21, 8);
    expect(8 * 2 + s * 20).toBeCloseTo(290);
  });

  it('labels are thinned so they do not overlap, newest always shown', () => {
    const step = labelStep(13.7);
    expect(step).toBe(3);
    expect(showLabelAt(20, 21, step)).toBe(true);
    expect(showLabelAt(19, 21, step)).toBe(false);
    expect(showLabelAt(17, 21, step)).toBe(true);
    expect(labelStep(60)).toBe(1);
  });

  it('bars fit the card or scroll when there are many', () => {
    const few = barLayout(290, 8, 10);
    expect(few.scrollable).toBe(false);
    expect(few.barWidth * 8 + 10 * 9).toBeLessThanOrEqual(290);
    expect(barLayout(290, 20, 10)).toEqual({ barWidth: 18, scrollable: true });
  });
});
