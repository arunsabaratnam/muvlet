import type { Answers, Goal } from '@/features/onboarding/answers';
import { foodTargets } from '@/features/onboarding/plan';

/** What the top of Food leads with: calories left, protein left, or just the meals (no calories). */
export type Mode = 'calories' | 'protein' | 'meals';

export type Targets = {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
};

/** What people change on Goal & diet, over what onboarding worked out. */
export type Overrides = {
  showFirst?: Mode;
  targets?: Partial<Record<keyof Targets, number>>;
};

export type Settings = {
  mode: Mode;
  goal: Goal | null;
  /** Under 18: Just meals always, and never a calorie target. */
  isMinor: boolean;
  /** Height, weight and age are known, so there are targets to aim at. */
  hasDetails: boolean;
  /** False in Just meals: no calorie number shows anywhere. */
  showCalories: boolean;
  targets: Targets | null;
};

export const OVERRIDES_KEY = 'food.overrides';

export const DIETS = ['Vegetarian', 'Vegan', 'Pescatarian', 'Halal'] as const;
export const AVOIDS = ['Dairy', 'Eggs', 'Gluten', 'Nuts', 'Shellfish', 'Soy'] as const;
export type Diet = (typeof DIETS)[number];
export type Avoid = (typeof AVOIDS)[number];

/** What people eat and leave out, from Goal & diet. Ideas use it to pick recipes. */
export type Prefs = { diet: Diet[]; avoid: Avoid[] };

export const PREFS_KEY = 'food.prefs';
export const NO_PREFS: Prefs = { diet: [], avoid: [] };

const MODES: Mode[] = ['calories', 'protein', 'meals'];
const TARGET_KEYS = ['calories', 'protein', 'carbs', 'fat'] as const;

/** Saved overrides, keeping only a known Show first and targets that are real positive numbers. */
export function readOverrides(saved: { showFirst?: unknown; targets?: unknown } | null): Overrides {
  const overrides: Overrides = {};
  if (MODES.includes(saved?.showFirst as Mode)) overrides.showFirst = saved!.showFirst as Mode;
  const targets = (saved?.targets ?? {}) as Record<string, unknown>;
  const kept = Object.fromEntries(
    TARGET_KEYS.filter((key) => {
      const value = targets[key];
      return typeof value === 'number' && Number.isFinite(value) && value > 0;
    }).map((key) => [key, targets[key] as number]),
  );
  if (Object.keys(kept).length) overrides.targets = kept;
  return overrides;
}

/** Saved prefs, keeping only the choices this version knows. */
export function readPrefs(saved: Partial<Record<keyof Prefs, unknown>> | null): Prefs {
  const known = <T extends string>(list: unknown, allowed: readonly T[]): T[] =>
    Array.isArray(list) ? list.filter((value): value is T => allowed.includes(value)) : [];
  return { diet: known(saved?.diet, DIETS), avoid: known(saved?.avoid, AVOIDS) };
}

const GOAL_MODE: Record<Goal, Mode> = {
  'Get stronger': 'protein',
  'Lose some fat': 'calories',
  'Feel fitter and healthier': 'meals',
  'Feel confident at the gym': 'meals',
};

const toFive = (n: number) => Math.round(n / 5) * 5;

function targetsFor(answers: Answers, edited: Overrides['targets'], isMinor: boolean): Targets {
  const plan = foodTargets(answers);
  const protein = edited?.protein ?? plan.protein ?? null;
  if (isMinor) return { calories: null, protein, carbs: null, fat: null };

  const calories = edited?.calories ?? plan.calories ?? null;
  if (calories === null || protein === null) return { calories, protein, carbs: null, fat: null };
  // Fat is 30% of calories; carbs make up the rest after protein and fat.
  const fat = edited?.fat ?? toFive((calories * 0.3) / 9);
  // Never below 0, even when protein and fat take up all the calories.
  const carbs = edited?.carbs ?? Math.max(0, toFive((calories - protein * 4 - fat * 9) / 4));
  return { calories, protein, carbs, fat };
}

/** Decides, in one place, what Food shows and aims at. Screens read this instead of deciding. */
export function deriveSettings(answers: Answers | null, overrides: Overrides): Settings {
  const goal = answers?.goal ?? null;
  // Height, weight and age count only once About you was answered, not its starting values.
  const hasDetails = !!answers && answers.aboutDone && !answers.skippedAbout;
  const isMinor = hasDetails && answers.age < 18;

  // With no age known (no answers, or About you skipped), nothing calorie-led until someone
  // chooses it: they may be under 18. A goal this version doesn't know leads with protein.
  const suggested: Mode = !hasDetails ? 'meals' : (goal && GOAL_MODE[goal]) || 'protein';
  let mode: Mode = overrides.showFirst ?? suggested;
  if (isMinor) mode = 'meals';

  return {
    mode,
    goal,
    isMinor,
    hasDetails,
    showCalories: mode !== 'meals',
    targets: hasDetails ? targetsFor(answers, overrides.targets, isMinor) : null,
  };
}
