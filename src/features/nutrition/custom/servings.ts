import { scaleLabel } from '../foods/portions';

const MOST = 20;

/** One step up or down: ¼, ½, 1, then halves; never below ¼ or above 20. */
export function stepServings(n: number, direction: 1 | -1): number {
  if (direction === 1) {
    if (n < 0.5) return 0.5;
    if (n < 1) return 1;
    return Math.min(n + 0.5, MOST);
  }
  if (n > 1) return Math.max(n - 0.5, 1);
  if (n > 0.5) return 0.5;
  return 0.25;
}

/** "2 bars (120 g)": the serving in the label's own words, times `n`, with grams when known. */
export function servingsLabel(n: number, servingLabel: string, servingGrams: number | null): string {
  const label = scaleLabel(servingLabel, n);
  return servingGrams ? `${label} (${Math.round(servingGrams * n)} g)` : label;
}
