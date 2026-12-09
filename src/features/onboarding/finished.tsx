import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { useDb } from '@/lib/db/context';
import { getJson, setJson } from '@/lib/db/kv';

export const FINISHED_KEY = 'onboarding.finished';
/** Set when the person accepts their plan ("Looks good"): the quiz is done, even if onboarding isn't. */
export const REACHED_PLAN_KEY = 'onboarding.reached-plan';

export type OnboardingFinished = {
  /** Onboarding was finished on this phone, now or on an earlier run. */
  finished: boolean;
  /** Finished in this run: Today opens on a new member's first day. */
  justFinished: boolean;
  finish(): Promise<void>;
  /** The quiz was done on this phone: the person accepted their plan. */
  reachedPlan: boolean;
  reachPlan(): Promise<void>;
};

const Context = createContext<OnboardingFinished | null>(null);

/**
 * Whether onboarding was finished on this phone, which the sign-in gate needs (sign-in-required
 * design). Answers are saved as people answer, so a saved answer can't say this. Renders nothing
 * until the flag is read; a flag that can't be read counts as not finished.
 */
export function OnboardingFinishedProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const [finished, setFinished] = useState<boolean | null>(null);
  const [justFinished, setJustFinished] = useState(false);
  const [reachedPlan, setReachedPlan] = useState(false);

  useEffect(() => {
    let live = true;
    const read = (key: string) => getJson<boolean>(db, key).catch(() => null);
    Promise.all([read(FINISHED_KEY), read(REACHED_PLAN_KEY)]).then(([done, saved]) => {
      if (!live) return;
      setReachedPlan(saved === true);
      setFinished(done === true);
    });
    return () => {
      live = false;
    };
  }, [db]);

  if (finished === null) return null;

  const value: OnboardingFinished = {
    finished,
    justFinished,
    async finish() {
      // A failed write only means onboarding runs again next launch; it doesn't hold anyone here.
      await setJson(db, FINISHED_KEY, true).catch(() => {});
      setJustFinished(true);
      setFinished(true);
    },
    reachedPlan,
    async reachPlan() {
      if (reachedPlan) return;
      await setJson(db, REACHED_PLAN_KEY, true).catch(() => {});
      setReachedPlan(true);
    },
  };
  return <Context value={value}>{children}</Context>;
}

export function useOnboardingFinished(): OnboardingFinished {
  const value = use(Context);
  if (!value) throw new Error('useOnboardingFinished must be used inside OnboardingFinishedProvider');
  return value;
}
