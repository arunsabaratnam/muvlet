import { getJson, setJson } from '@/lib/db/kv';
import type { Db } from '@/lib/db/types';

import { DEFAULT_ANSWERS, type Answers } from './answers';

export const ANSWERS_KEY = 'onboarding.answers';

/** The answers last saved, or null if onboarding never saved any. Fields added since fill in from the defaults. */
export async function loadAnswers(db: Db): Promise<Answers | null> {
  const saved = await getJson<Partial<Answers>>(db, ANSWERS_KEY);
  return saved ? { ...DEFAULT_ANSWERS, ...saved } : null;
}

export async function saveAnswers(db: Db, answers: Answers) {
  await setJson(db, ANSWERS_KEY, answers);
}
