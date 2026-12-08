import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { DEFAULT_ANSWERS, type Answers, type Goal } from '@/features/onboarding/answers';
import { loadAnswers, saveAnswers as storeAnswers } from '@/features/onboarding/saved-answers';
import { useDb } from '@/lib/db/context';
import { getJson, setJson } from '@/lib/db/kv';

import {
  deriveSettings,
  NO_PREFS,
  OVERRIDES_KEY,
  PREFS_KEY,
  readPrefs,
  type Overrides,
  type Prefs,
  type Settings,
} from './settings';

/** Everything Goal & diet saves at once. */
export type GoalAndDiet = { goal: Goal | null; overrides: Overrides; prefs: Prefs };

type SettingsStore = {
  settings: Settings;
  answers: Answers | null;
  overrides: Overrides;
  prefs: Prefs;
  /** Each save writes first and changes what screens see only once it's stored; it rejects if not. */
  saveAnswers: (answers: Answers) => Promise<void>;
  saveOverrides: (overrides: Overrides) => Promise<void>;
  saveGoalAndDiet: (change: GoalAndDiet) => Promise<void>;
};

const Context = createContext<SettingsStore | null>(null);

type Saved = { answers: Answers | null; overrides: Overrides; prefs: Prefs };

/** Loads onboarding answers and Goal & diet changes, and works out Food's settings from them. */
export function NutritionSettingsProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const [saved, setSaved] = useState<Saved | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([loadAnswers(db), getJson<Overrides>(db, OVERRIDES_KEY), getJson<Prefs>(db, PREFS_KEY)])
      .then(([answers, overrides, prefs]) => ({
        answers,
        overrides: overrides ?? {},
        prefs: readPrefs(prefs),
      }))
      // A database that can't be read shouldn't stop the app: start as if nothing was saved.
      .catch(() => ({ answers: null, overrides: {}, prefs: NO_PREFS }))
      .then((loaded) => {
        if (live) setSaved(loaded);
      });
    return () => {
      live = false;
    };
  }, [db]);

  if (!saved) return null;

  const saveAnswers = async (answers: Answers) => {
    await storeAnswers(db, answers);
    setSaved((current) => ({ ...current!, answers }));
  };
  const saveOverrides = async (overrides: Overrides) => {
    await setJson(db, OVERRIDES_KEY, overrides);
    setSaved((current) => ({ ...current!, overrides }));
  };
  const saveGoalAndDiet = async ({ goal, overrides, prefs }: GoalAndDiet) => {
    // A new goal goes into the onboarding answers, over the defaults if there are none yet.
    const answers =
      goal === (saved.answers?.goal ?? null) ? saved.answers : { ...(saved.answers ?? DEFAULT_ANSWERS), goal };
    await db.withTransactionAsync(async () => {
      if (answers !== saved.answers) await storeAnswers(db, answers!);
      await setJson(db, OVERRIDES_KEY, overrides);
      await setJson(db, PREFS_KEY, prefs);
    });
    setSaved({ answers, overrides, prefs });
  };

  return (
    <Context
      value={{
        settings: deriveSettings(saved.answers, saved.overrides),
        answers: saved.answers,
        overrides: saved.overrides,
        prefs: saved.prefs,
        saveAnswers,
        saveOverrides,
        saveGoalAndDiet,
      }}>
      {children}
    </Context>
  );
}

export function useNutritionSettings(): SettingsStore {
  const store = use(Context);
  if (!store) throw new Error('useNutritionSettings must be used inside NutritionSettingsProvider');
  return store;
}

/** The store, or null where there isn't one (onboarding rendered on its own in tests). */
export function useOptionalNutritionSettings(): SettingsStore | null {
  return use(Context);
}

/** False in Just meals: screens show calories only when this is true. */
export function useShowCalories(): boolean {
  return useNutritionSettings().settings.showCalories;
}
