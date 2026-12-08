import { withCommas } from '@/features/onboarding/plan';

import { LATE_NIGHT_ENDS } from '../log/dates';
import type { Nutrients, Slot } from '../log/types';
import type { Diet, Prefs, Settings } from '../settings';

import type { Kind } from './food-tags';
import type { ReadyRecipe } from './recipe';

/** The meal to suggest for: the next one coming up. At 3:30 pm that's dinner. */
export function ideaSlot(now: Date): Slot {
  const minutes = now.getHours() * 60 + now.getMinutes();
  // Food after midnight is a late snack, not breakfast.
  if (minutes < LATE_NIGHT_ENDS) return 'snack';
  if (minutes < 10 * 60 + 30) return 'breakfast';
  if (minutes < 14 * 60 + 30) return 'lunch';
  if (minutes < 21 * 60) return 'dinner';
  return 'snack';
}

/** The dishes each diet allows. */
const DIET_KINDS: Record<Exclude<Diet, 'Halal'>, Kind[]> = {
  Vegetarian: ['vegetarian', 'vegan'],
  Vegan: ['vegan'],
  Pescatarian: ['fish', 'vegetarian', 'vegan'],
};

/** True when a recipe suits every diet picked and holds nothing the person avoids. */
export function fitsPrefs(recipe: Pick<ReadyRecipe, 'kind' | 'contains' | 'halal'>, prefs: Prefs) {
  const diets = prefs.diet.every((diet) =>
    diet === 'Halal' ? recipe.halal : DIET_KINDS[diet].includes(recipe.kind),
  );
  return diets && !recipe.contains.some((item) => prefs.avoid.includes(item));
}

/** Calories left today, only where calories show and there's a target to count down from. */
export function caloriesLeft(settings: Settings, eaten: Nutrients): number | null {
  const target = settings.targets?.calories ?? null;
  return settings.showCalories && target !== null ? target - eaten.calories : null;
}

/** Best first for this person: what fits the calories left, then what their goal cares about. */
export function rankIdeas(recipes: ReadyRecipe[], settings: Settings, eaten: Nutrients): ReadyRecipe[] {
  const left = caloriesLeft(settings, eaten);
  const fits = (r: ReadyRecipe) => (left === null || r.totals.calories <= left ? 0 : 1);
  const score = (r: ReadyRecipe): number[] => {
    if (settings.mode === 'meals') return [-r.vegServings, -r.totals.protein];
    if (settings.mode === 'calories') return [-(r.totals.protein / Math.max(r.totals.calories, 1))];
    return [-r.totals.protein];
  };
  return [...recipes].sort((a, b) => {
    const keys = [fits(a) - fits(b), ...score(a).map((s, i) => s - score(b)[i])];
    return keys.find((k) => k !== 0) ?? a.name.localeCompare(b.name);
  });
}

const PLURAL: Record<Slot, string> = {
  breakfast: 'breakfasts',
  lunch: 'lunches',
  dinner: 'dinners',
  snack: 'snacks',
};

type HomeIdeas = { title: string; subtitle: string | null; recipes: ReadyRecipe[] };

/**
 * Food's two ideas for the next meal: the slot's recipes that suit the person and, when calories
 * count, fit what's left today. Null when nothing does; never a fallback that doesn't fit.
 */
export function homeIdeas(
  recipes: ReadyRecipe[],
  { slot, settings, prefs, eaten }: { slot: Slot; settings: Settings; prefs: Prefs; eaten: Nutrients },
): HomeIdeas | null {
  const left = caloriesLeft(settings, eaten);
  const suitable = recipes.filter(
    (r) => r.slots.includes(slot) && fitsPrefs(r, prefs) && (left === null || r.totals.calories <= left),
  );
  if (!suitable.length) return null;

  const filling = settings.mode === 'calories';
  const title = filling ? `Filling ${PLURAL[slot]}` : slot === 'snack' ? 'Snack ideas' : `Ideas for ${slot}`;
  const parts = [
    ...(prefs.diet.length ? [prefs.diet.join(', ')] : []),
    ...(filling && left !== null ? [`under ${withCommas(Math.floor(left))} kcal`] : []),
  ];
  return {
    title,
    subtitle: parts.length ? parts.join(' · ') : null,
    recipes: rankIdeas(suitable, settings, eaten).slice(0, 2),
  };
}

/** "1,090 kcal · 52 g protein left today": what's still to eat, under Ideas' title. */
export function ideasLine(settings: Settings, eaten: Nutrients): string | null {
  const { targets } = settings;
  if (settings.mode === 'meals' || !targets) return null;
  const parts: string[] = [];
  const kcal = caloriesLeft(settings, eaten);
  if (kcal !== null && Math.round(kcal) > 0) parts.push(`${withCommas(Math.round(kcal))} kcal`);
  if (targets.protein !== null) {
    const protein = Math.round(targets.protein - eaten.protein);
    if (protein > 0) parts.push(`${protein} g protein`);
  }
  return parts.length ? `${parts.join(' · ')} left today` : null;
}
