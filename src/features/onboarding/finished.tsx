import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { useDb } from '@/lib/db/context';
import { getJson, setJson } from '@/lib/db/kv';

export const FINISHED_KEY = 'onboarding.finished';

export type OnboardingFinished = {
  /** Onboarding was finished on this phone, now or on an earlier run. */
  finished: boolean;
  /** Finished in this run: Today opens on a new member's first day. */
  justFinished: boolean;
  finish(): Promise<void>;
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

  useEffect(() => {
    let live = true;
    getJson<boolean>(db, FINISHED_KEY)
      .catch(() => null)
      .then((saved) => {
        if (live) setFinished(saved === true);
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
  };
  return <Context value={value}>{children}</Context>;
}

export function useOnboardingFinished(): OnboardingFinished {
  const value = use(Context);
  if (!value) throw new Error('useOnboardingFinished must be used inside OnboardingFinishedProvider');
  return value;
}
