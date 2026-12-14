import type { Content } from '../content/types';
import { swapTarget, targetFor, type PlanExercise } from '../domain/build-plan';
import type { Profile } from '../domain/profile';

/** What the exercise library is picking for: the live workout, a plan workout, or a swap in either. */
export type PickTarget =
  | { kind: 'live' }
  | { kind: 'swap-live'; exIndex: number }
  | { kind: 'workout'; workoutId: string }
  | { kind: 'swap-workout'; workoutId: string; index: number };

/** Picks for a plan workout, waiting for its edit screen, which holds unsaved changes of its own. */
export type PickResult = { target: Extract<PickTarget, { kind: 'workout' | 'swap-workout' }>; ids: string[] };

/**
 * A workout's rows with a pick applied: added exercises at the end with default targets, or one
 * row swapped, keeping its targets unless it goes between timed and counted.
 */
export function applyPick(rows: PlanExercise[], pick: PickResult, profile: Profile, content: Content): PlanExercise[] {
  const exercises = pick.ids.map((id) => content.exercise(id)).filter((e) => e !== undefined);
  if (pick.target.kind === 'workout') {
    return [...rows, ...exercises.map((e) => ({ exerciseId: e.id, ...targetFor(e, profile, content) }))];
  }
  const { index } = pick.target;
  const to = exercises[0];
  if (!to || !rows[index]) return rows;
  return rows.map((row, i) => (i === index ? { exerciseId: to.id, ...swapTarget(row, to, profile, content) } : row));
}
