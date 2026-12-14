import { KG_PER_LB } from '@/features/onboarding/answers';

import type { Content, Pattern } from '../content/types';
import type { SessionSummary } from './schedule';

export type SetKind = 'normal' | 'warmup' | 'drop' | 'failure';

/** One set as logged. Weights are kept in kg; `enteredUnit` is how the person typed it. */
export type LoggedSet = {
  exerciseId: string;
  /** The exercise's place in the workout. */
  exercisePosition: number;
  setIndex: number;
  kind: SetKind;
  weightKg: number | null;
  enteredUnit: 'lb' | 'kg' | null;
  reps: number | null;
  durationSeconds: number | null;
  /** When it was ticked; null for a set left undone. */
  doneAt: string | null;
};

export type LoggedSession = SessionSummary & {
  name: string;
  notes: string;
  programId: string | null;
  sets: LoggedSet[];
};

/** Ticked sets that count: warm-ups never do. */
const working = (s: LoggedSet) => s.doneAt !== null && s.kind !== 'warmup';
const newestFirst = (history: LoggedSession[]) => [...history].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));

/** Last time's working sets for an exercise, in order, for the Previous column. */
export function previousSets(exerciseId: string, history: LoggedSession[]): LoggedSet[] {
  for (const session of newestFirst(history)) {
    const sets = session.sets.filter((s) => s.exerciseId === exerciseId && working(s));
    if (sets.length) return [...sets].sort((a, b) => a.setIndex - b.setIndex);
  }
  return [];
}

/** Weight × reps over the ticked working sets. */
export function volumeKg(sets: LoggedSet[]): number {
  return sets.filter(working).reduce((sum, s) => sum + (s.weightKg ?? 0) * (s.reps ?? 0), 0);
}

export type Best = { exerciseId: string; type: 'heaviest' | 'most-reps'; weightKg: number; reps: number };

const weightKey = (kg: number) => Math.round(kg * 100);

/**
 * This session's new bests: a heavier weight than ever, or more reps at a weight lifted before.
 * Only for exercises done before, so a first workout isn't all bests. Worked out, never stored.
 */
export function bests(session: LoggedSession, history: LoggedSession[]): Best[] {
  const found: Best[] = [];
  const now = session.sets.filter((s) => working(s) && s.weightKg !== null && s.reps !== null);
  for (const exerciseId of [...new Set(now.map((s) => s.exerciseId))]) {
    const prior = history
      .filter((h) => h.id !== session.id)
      .flatMap((h) => h.sets)
      .filter((s) => s.exerciseId === exerciseId && working(s) && s.weightKg !== null && s.reps !== null);
    if (!prior.length) continue;
    const mine = now.filter((s) => s.exerciseId === exerciseId);

    const heaviestBefore = Math.max(...prior.map((s) => s.weightKg!));
    const top = mine.reduce((a, b) => (b.weightKg! > a.weightKg! || (b.weightKg === a.weightKg && b.reps! > a.reps!) ? b : a));
    if (top.weightKg! > heaviestBefore) {
      found.push({ exerciseId, type: 'heaviest', weightKg: top.weightKg!, reps: top.reps! });
      continue;
    }

    const repsBefore = new Map<number, number>();
    for (const s of prior) repsBefore.set(weightKey(s.weightKg!), Math.max(repsBefore.get(weightKey(s.weightKg!)) ?? 0, s.reps!));
    const better = mine
      .filter((s) => repsBefore.has(weightKey(s.weightKg!)) && s.reps! > repsBefore.get(weightKey(s.weightKg!))!)
      .sort((a, b) => b.weightKg! - a.weightKg! || b.reps! - a.reps!)[0];
    if (better) found.push({ exerciseId, type: 'most-reps', weightKg: better.weightKg!, reps: better.reps! });
  }
  return found;
}

const LOWER: Pattern[] = ['squat', 'hinge', 'lunge', 'glutes', 'calves'];
const PUSH: Pattern[] = ['push-horizontal', 'push-vertical'];
const PULL: Pattern[] = ['pull-horizontal', 'pull-vertical'];

/** What a session trained, from its movements, for Progress's colours. */
export function sessionKind(session: LoggedSession, content: Content): 'push' | 'pull' | 'legs' | 'upper' | 'full' | 'stretch' {
  const patterns = new Set(session.sets.map((s) => content.exercise(s.exerciseId)?.pattern).filter((p): p is Pattern => !!p));
  const has = (list: Pattern[]) => list.some((p) => patterns.has(p));
  const lower = has(LOWER);
  const push = has(PUSH);
  const pull = has(PULL);
  if (lower && (push || pull)) return 'full';
  if (lower) return 'legs';
  if (push && pull) return 'upper';
  if (push) return 'push';
  if (pull) return 'pull';
  if (patterns.has('arms') || patterns.has('shoulders-isolation')) return 'upper';
  return 'full';
}

/**
 * A stored kg weight in the person's unit. Typed in that unit, it reads back exactly (to the
 * half: 45 lb stays 45, not 44.99); typed in the other unit, to one decimal place.
 */
export function displayWeight(kg: number, unit: 'lb' | 'kg', entered: 'lb' | 'kg' | null): number {
  const value = unit === 'lb' ? kg / KG_PER_LB : kg;
  const step = entered === unit ? 0.5 : 0.1;
  // `|| 0` turns a rounded -0 into 0.
  return Number((Math.round(value / step) * step).toFixed(1)) || 0;
}
