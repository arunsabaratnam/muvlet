import type { Config } from '../content/types';

/**
 * About how long a workout takes, to the nearest 5 minutes: its sets at `setMinutes` each plus
 * the warm-up. A member's first workout ever is capped at `firstSessionMaxSets` sets an exercise.
 */
export function workoutMinutes(sets: number[], config: Config, first: boolean): number {
  const total = sets.reduce((sum, n) => sum + (first ? Math.min(n, config.firstSessionMaxSets) : n), 0);
  return Math.max(5, Math.round((total * config.setMinutes + config.warmupMinutes) / 5) * 5);
}
