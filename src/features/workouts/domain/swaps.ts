import type { Content, Exercise } from '../content/types';
import type { Profile } from './profile';
import { avoids, fits } from './tags';

/**
 * What can replace an exercise: the same movement with kit the person has and nothing they asked
 * to go easy on, easiest first; then anything else that works the same main muscles.
 */
export function swapOptions(exerciseId: string, profile: Profile, content: Content): { best: Exercise[]; more: Exercise[] } {
  const exercise = content.exercise(exerciseId);
  if (!exercise) return { best: [], more: [] };
  const best = content
    .byPattern(exercise.pattern)
    .filter((e) => e.id !== exercise.id && fits(e, profile) && avoids(e, profile))
    .sort((a, b) => a.level - b.level);
  const taken = new Set([exercise.id, ...best.map((e) => e.id)]);
  const more = content.exercises.filter(
    (e) => !taken.has(e.id) && fits(e, profile) && e.primary.some((area) => exercise.primary.includes(area)),
  );
  return { best, more };
}
