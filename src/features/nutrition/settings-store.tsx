import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import type { Answers } from '@/features/onboarding/answers';
import { loadAnswers, saveAnswers as storeAnswers } from '@/features/onboarding/saved-answers';
import { useDb } from '@/lib/db/context';
import { getJson, setJson } from '@/lib/db/kv';

import { deriveSettings, OVERRIDES_KEY, type Overrides, type Settings } from './settings';

type SettingsStore = {
  settings: Settings;
  answers: Answers | null;
  overrides: Overrides;
  saveAnswers: (answers: Answers) => Promise<void>;
  saveOverrides: (overrides: Overrides) => Promise<void>;
};

const Context = createContext<SettingsStore | null>(null);

type Saved = { answers: Answers | null; overrides: Overrides };

/** Loads onboarding answers and Goal & diet changes, and works out Food's settings from them. */
export function NutritionSettingsProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const [saved, setSaved] = useState<Saved | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([loadAnswers(db), getJson<Overrides>(db, OVERRIDES_KEY)])
      .then(([answers, overrides]) => ({ answers, overrides: overrides ?? {} }))
      // A database that can't be read shouldn't stop the app: start as if nothing was saved.
      .catch(() => ({ answers: null, overrides: {} }))
      .then((loaded) => {
        if (live) setSaved(loaded);
      });
    return () => {
      live = false;
    };
  }, [db]);

  if (!saved) return null;

  const saveAnswers = async (answers: Answers) => {
    setSaved((current) => ({ overrides: {}, ...current, answers }));
    await storeAnswers(db, answers);
  };
  const saveOverrides = async (overrides: Overrides) => {
    setSaved((current) => ({ answers: null, ...current, overrides }));
    await setJson(db, OVERRIDES_KEY, overrides);
  };

  return (
    <Context
      value={{
        settings: deriveSettings(saved.answers, saved.overrides),
        answers: saved.answers,
        overrides: saved.overrides,
        saveAnswers,
        saveOverrides,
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
