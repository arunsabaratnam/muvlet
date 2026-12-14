import type { Exercise } from '../content/types';
import type { Profile } from './profile';

export type Tag = 'go-easy' | 'new-move' | 'in-plan';

/** The person has everything the exercise needs. */
export const fits = (exercise: Exercise, profile: Profile) =>
  exercise.equipment.every((item) => profile.kit.has(item));

/** It loads none of the body areas the person asked to go easy on. */
export const avoids = (exercise: Exercise, profile: Profile) =>
  !exercise.avoidFor.some((area) => profile.limits.includes(area));

/** Right for their experience: first-timers start with level 1, everyone else up to level 2. */
export const suits = (exercise: Exercise, profile: Profile) =>
  exercise.level <= (profile.experience === 'Never lifted' ? 1 : 2);

/** Labels for an exercise from the person's current answers, worked out when shown, never stored. */
export function tagsFor(exercise: Exercise, profile: Profile, planExerciseIds?: Set<string>): Tag[] {
  const tags: Tag[] = [];
  if (!avoids(exercise, profile)) tags.push('go-easy');
  if (profile.experience === 'Never lifted' && exercise.level >= 2) tags.push('new-move');
  if (planExerciseIds?.has(exercise.id)) tags.push('in-plan');
  return tags;
}
