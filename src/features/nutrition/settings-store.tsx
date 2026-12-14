import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { DEFAULT_ANSWERS, type Answers, type Goal } from '@/features/onboarding/answers';
import { loadAnswers, saveAnswers as storeAnswers } from '@/features/onboarding/saved-answers';
import { useDb } from '@/lib/db/context';
import type { Db } from '@/lib/db/types';
import { getJson, setJson } from '@/lib/db/kv';

import {
  deriveSettings,
  NO_PREFS,
  OVERRIDES_KEY,
  PREFS_KEY,
  readOverrides,
  readPrefs,
  type Overrides,
  type Prefs,
  type Settings,
} from './settings';

/** Everything Goal & diet saves at once. */
export type GoalAndDiet = { goal: Goal | null; overrides: Overrides; prefs: Prefs };

/** What Your details changes in the onboarding answers. */
export type Details = Pick<Answers, 'sex' | 'heightCm' | 'weightKg' | 'age' | 'heightUnits' | 'weightUnits'>;

type SettingsStore = {
  settings: Settings;
  answers: Answers | null;
  overrides: Overrides;
  prefs: Prefs;
  /** Each save writes first and changes what screens see only once it's stored; it rejects if not. */
  saveAnswers: (answers: Answers) => Promise<void>;
  saveOverrides: (overrides: Overrides) => Promise<void>;
  saveGoalAndDiet: (change: GoalAndDiet) => Promise<void>;
  /** Height, weight, age and sex added later, kept with the rest of the onboarding answers. */
  saveDetails: (details: Details) => Promise<void>;
  /** An area to go easy on from now on (Form check's Something hurts), in place of "Nothing". */
  addLimit: (area: string) => Promise<void>;
  /** Training days (Sunday-first), changed from the workout plan; everything else stays as saved. */
  saveDays: (days: number[]) => Promise<void>;
};

const Context = createContext<SettingsStore | null>(null);

type Saved = { answers: Answers | null; overrides: Overrides; prefs: Prefs };

async function readSaved(db: Db): Promise<Saved> {
  const [answers, overrides, prefs] = await Promise.all([
    loadAnswers(db),
    getJson<Overrides>(db, OVERRIDES_KEY),
    getJson<Prefs>(db, PREFS_KEY),
  ]);
  return { answers, overrides: readOverrides(overrides), prefs: readPrefs(prefs) };
}

/** Loads onboarding answers and Goal & diet changes, and works out Food's settings from them. */
export function NutritionSettingsProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const [saved, setSaved] = useState<(Saved & { unread?: true }) | null>(null);

  useEffect(() => {
    let live = true;
    readSaved(db)
      // A database that can't be read shouldn't stop the app: start as if nothing was saved,
      // but remember that it's unread, so a save doesn't write over what's really there.
      .catch((): Saved & { unread: true } => ({ answers: null, overrides: {}, prefs: NO_PREFS, unread: true }))
      .then((loaded) => {
        if (live) setSaved(loaded);
      });
    return () => {
      live = false;
    };
  }, [db]);

  if (!saved) return null;

  // What's saved: read again first if the startup read failed. If it still can't be read, the
  // save fails rather than writing defaults over the person's answers.
  const current = async (): Promise<Saved> => {
    if (!saved.unread) return saved;
    const fresh = await readSaved(db);
    setSaved(fresh);
    return fresh;
  };

  const saveAnswers = async (answers: Answers) => {
    await current();
    await storeAnswers(db, answers);
    setSaved((was) => ({ ...was!, answers }));
  };
  const saveOverrides = async (overrides: Overrides) => {
    await current();
    await setJson(db, OVERRIDES_KEY, overrides);
    setSaved((was) => ({ ...was!, overrides }));
  };
  const saveGoalAndDiet = async ({ goal, overrides, prefs }: GoalAndDiet) => {
    const base = (await current()).answers;
    // A new goal goes into the onboarding answers, over the defaults if there are none yet.
    const answers = goal === (base?.goal ?? null) ? base : { ...(base ?? DEFAULT_ANSWERS), goal };
    await db.withTransactionAsync(async () => {
      if (answers !== base) await storeAnswers(db, answers!);
      await setJson(db, OVERRIDES_KEY, overrides);
      await setJson(db, PREFS_KEY, prefs);
    });
    setSaved({ answers, overrides, prefs });
  };
  const saveDetails = async (details: Details) => {
    const base = await current();
    // Only these fields: everything else stays as onboarding saved it.
    const { sex, heightCm, weightKg, age, heightUnits, weightUnits } = details;
    const answers: Answers = {
      ...(base.answers ?? DEFAULT_ANSWERS),
      ...{ sex, heightCm, weightKg, age, heightUnits, weightUnits },
      aboutDone: true,
      skippedAbout: false,
    };
    await storeAnswers(db, answers);
    setSaved({ ...base, answers });
  };
  const addLimit = async (area: string) => {
    const base = await current();
    const was = base.answers ?? DEFAULT_ANSWERS;
    if (was.limits.includes(area)) return;
    // Any area replaces "Nothing", as it does in onboarding; everything else stays as saved.
    const answers: Answers = { ...was, limits: [...was.limits.filter((limit) => limit !== 'Nothing'), area] };
    await storeAnswers(db, answers);
    setSaved({ ...base, answers });
  };

  const saveDays = async (days: number[]) => {
    const base = await current();
    const answers: Answers = { ...(base.answers ?? DEFAULT_ANSWERS), days };
    await storeAnswers(db, answers);
    setSaved({ ...base, answers });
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
        saveDetails,
        addLimit,
        saveDays,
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
