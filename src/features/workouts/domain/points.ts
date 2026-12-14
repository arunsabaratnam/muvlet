import { WORKOUT_POINTS } from '@/features/progress/levels';

/** Points from workouts done, plus the 50 for building the plan. Meals and stretches join later. */
export function workoutPoints(finished: number, hasPlan: boolean): number {
  return WORKOUT_POINTS * finished + (hasPlan ? 50 : 0);
}
