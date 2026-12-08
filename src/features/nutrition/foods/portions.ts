import { withCommas } from '@/features/onboarding/plan';

import { itemNutrients } from '../log/totals';
import type { NewItem, Nutrients } from '../log/types';
import type { Settings } from '../settings';

import { fraction } from './fraction';
import type { Food, Portion } from './types';

const GLYPHS: Record<string, number> = { '¼': 1 / 4, '⅓': 1 / 3, '½': 1 / 2, '⅔': 2 / 3, '¾': 3 / 4 };

/** "1½ cups, chopped" → 1.5 and "cups, chopped"; null when the label doesn't start with an amount. */
function readAmount(label: string): { amount: number; rest: string } | null {
  const match = /^(\d+(?:\.\d+)?)?([¼⅓½⅔¾])?\s+(.+)$/.exec(label);
  if (!match || (!match[1] && !match[2])) return null;
  return { amount: Number(match[1] ?? 0) + (match[2] ? GLYPHS[match[2]] : 0), rest: match[3] };
}

// Sizes and units that read the same for one or many.
const SAME = new Set([
  'medium', 'small', 'large', 'extra', 'jumbo', 'mini', 'regular', 'whole', 'each', 'cubic',
  'oz', 'fl', 'lb', 'g', 'kg', 'ml', 'tbsp', 'tsp', 'nlea',
]);

// Nouns that take "-es" after an "o".
const OES = new Set(['potato', 'tomato']);

function plural(word: string) {
  const lower = word.toLowerCase();
  if (SAME.has(lower)) return word;
  if (/(ch|sh|x|ss)$/i.test(word) || OES.has(lower)) return `${word}es`;
  if (/s$/i.test(word)) return word;
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

function singular(word: string) {
  if (SAME.has(word.toLowerCase())) return word;
  if (/ies$/i.test(word)) return `${word.slice(0, -3)}y`;
  if (/(ch|sh|x|ss)es$/i.test(word) || OES.has(word.toLowerCase().slice(0, -2))) return word.slice(0, -2);
  if (/[^s]s$/i.test(word)) return word.slice(0, -1);
  return word;
}

/** A portion's label for `factor` times the amount: "1 cup" × 1.5 → "1½ cups". */
export function scaleLabel(label: string, factor: number): string {
  if (factor === 1) return label;
  const parsed = readAmount(label);
  if (!parsed) return `${fraction(factor)} × ${label}`;
  const amount = parsed.amount * factor;
  // The unit runs to the first comma or bracket. Only a one-word unit ("cup", "banana") changes
  // number; "small/regular fillet" or "5.3 oz container" reads right as it is.
  const [, unit, tail] = /^([^,(]*?)(\s*[,(].*)?$/s.exec(parsed.rest)!;
  let word = unit;
  if (/^\p{L}+$/u.test(unit)) {
    if (amount > 1 && parsed.amount <= 1) word = plural(unit);
    else if (amount <= 1 && parsed.amount > 1) word = singular(unit);
  }
  return `${fraction(amount)} ${word}${tail ?? ''}`;
}

/** The amount tiles on a food's page: half, one and one and a half of its usual amount. */
export function portionTiles(food: Food): Portion[] {
  const usual = food.portions[food.defaultPortion];
  return [0.5, 1, 1.5].map((factor) => ({
    label: scaleLabel(usual.label, factor),
    grams: usual.grams * factor,
  }));
}

/** A hand-size comparison for cups and spoons, so an amount is easy to picture. */
export function handGuide(label: string): string | null {
  const parsed = readAmount(label);
  if (!parsed) return null;
  const unit = parsed.rest.split(/[\s,]/)[0].toLowerCase();
  if (unit === 'cup' || unit === 'cups') {
    if (parsed.amount <= 0.5) return 'about a cupped hand';
    return parsed.amount === 1 ? 'about the size of your fist' : null;
  }
  if (parsed.amount !== 1) return null;
  if (unit === 'tablespoon' || unit === 'tbsp') return 'about the size of your thumb';
  if (unit === 'teaspoon' || unit === 'tsp') return 'about a fingertip';
  return null;
}

/** An item to log: the food's nutrients for this amount, kept as they are now. */
export function foodItem(
  food: Pick<Food, 'id' | 'name' | 'per100g' | 'fruitVeg'>,
  grams: number,
  label: string,
): NewItem {
  return {
    foodId: food.id,
    name: food.name,
    grams,
    amountLabel: label,
    per100g: food.per100g,
    nutrients: itemNutrients(food.per100g, grams),
    fruitVegGrams: food.fruitVeg ? grams : 0,
    extra: false,
  };
}

/**
 * The line above "Add": what's left of the day's targets once this is added. Calories only
 * where they're shown; a calm note when they'd go past; nothing without targets.
 */
export function leavesLine(
  settings: Settings,
  eaten: Nutrients,
  adding: Nutrients,
  isToday: boolean,
): string | null {
  const { targets } = settings;
  if (!targets) return null;
  const day = isToday ? 'today' : 'that day';

  const parts: string[] = [];
  if (settings.showCalories && targets.calories !== null) {
    const left = Math.round(targets.calories - eaten.calories - adding.calories);
    if (left < 0) return `Goes ${withCommas(-left)} kcal past ${day}'s target`;
    parts.push(`${withCommas(left)} kcal`);
  }
  if (targets.protein !== null) {
    const left = Math.round(targets.protein - eaten.protein - adding.protein);
    if (left > 0) parts.push(`${left} g protein`);
  }
  return parts.length ? `Leaves ${parts.join(' · ')} for ${day}` : null;
}
