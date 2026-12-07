import type { Step, Week } from '@/features/today/day';
import { DAYS } from '@/features/today/days';

import type { ReadId } from './reads';

export type PickDay = { steps: Step[]; week: Week; paused: boolean };

type Picks = [ReadId, ReadId, ReadId];

/**
 * Three reads for the state of the day: the first for right now, then two up next. Workout and
 * recovery reads come before food, so Sage isn't always second.
 */
export function pickReads({ steps, week, paused }: PickDay): Picks {
  const workout = steps.find((step) => step.id === 'workout');
  const dinner = steps.find((step) => step.id === 'dinner');
  const food: ReadId = dinner?.doneAt !== undefined ? 'breakfasts' : 'protein';

  if (paused) return ['easy-stretch', 'rest-days', food];
  if (workout && workout.doneAt !== undefined && !workout.skipped) {
    return ['sore-or-hurt', food, 'rest-days'];
  }
  if (workout && workout.doneAt === undefined) {
    // A lighter comeback starts from the beginning: how heavy to start.
    const rex: ReadId = workout.lite || week.fresh ? 'how-heavy' : 'add-a-little';
    return [rex, 'bench-setup', 'machine-taken'];
  }
  // A rest day, or a workout that was skipped or hasn't been moved to today.
  return ['rest-days', 'easy-stretch', food];
}

/** The normal day's picks, for a For you page opened without any. */
export const DEFAULT_PICKS = pickReads({
  steps: DAYS.normal.steps,
  week: DAYS.normal.week,
  paused: false,
});
