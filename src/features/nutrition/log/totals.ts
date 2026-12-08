import type { Targets } from '../settings';

import type { LogEntry, Nutrients } from './types';

export const ZERO: Nutrients = { calories: 0, protein: 0, carbs: 0, fat: 0 };
const KEYS = ['calories', 'protein', 'carbs', 'fat'] as const;

/** One serving of fruit or veg is 80 g. */
export const FRUIT_VEG_SERVING_GRAMS = 80;

function map(f: (key: keyof Nutrients) => number): Nutrients {
  return { calories: f('calories'), protein: f('protein'), carbs: f('carbs'), fat: f('fat') };
}

export function itemNutrients(per100g: Nutrients, grams: number): Nutrients {
  return map((key) => (per100g[key] * grams) / 100);
}

/** How much of the meal was eaten: servings of a saved meal times the portion. */
function multiplier(entry: LogEntry) {
  return (entry.servings ?? 1) * entry.portion;
}

/** A meal's nutrients: its items scaled by servings and portion, plus one-off extras as they are. */
export function entryTotals(entry: LogEntry): Nutrients {
  const scale = multiplier(entry);
  return map((key) =>
    entry.items.reduce(
      (sum, item) => sum + item.nutrients[key] * (item.extra ? 1 : scale),
      0,
    ),
  );
}

export function dayTotals(entries: LogEntry[]): Nutrients & { fruitVegServings: number } {
  const total = { ...ZERO };
  let fruitVegGrams = 0;
  for (const entry of entries) {
    const meal = entryTotals(entry);
    for (const key of KEYS) total[key] += meal[key];
    const scale = multiplier(entry);
    for (const item of entry.items) fruitVegGrams += item.fruitVegGrams * (item.extra ? 1 : scale);
  }
  return { ...total, fruitVegServings: Math.floor(fruitVegGrams / FRUIT_VEG_SERVING_GRAMS) };
}

/** What's left of each target: negative when over, null where there's no target. */
export function left(targets: Targets, eaten: Nutrients): Record<keyof Nutrients, number | null> {
  return {
    calories: targets.calories === null ? null : targets.calories - eaten.calories,
    protein: targets.protein === null ? null : targets.protein - eaten.protein,
    carbs: targets.carbs === null ? null : targets.carbs - eaten.carbs,
    fat: targets.fat === null ? null : targets.fat - eaten.fat,
  };
}
