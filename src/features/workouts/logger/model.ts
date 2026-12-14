import { newId } from '@/lib/db/id';

import type { LiveExercise, LiveSession, LiveSet } from '../data/types';
import type { PlanExercise } from '../domain/build-plan';

/** An exercise's targets, without which exercise it is. */
export type Target = Omit<PlanExercise, 'exerciseId'>;

/** Where a workout came from: a workout in the person's plan, a plan's day tried once, or nothing. */
export type Origin = Pick<LiveSession, 'userWorkoutId' | 'userProgramId' | 'programId'>;

const blankSet = (): LiveSet => ({
  id: newId(),
  kind: 'normal',
  weightKg: null,
  enteredUnit: null,
  reps: null,
  durationSeconds: null,
  doneAt: null,
});

const blankExercise = (exerciseId: string, target: Target, sets = target.sets): LiveExercise => ({
  exerciseId,
  restSeconds: target.restSeconds,
  repsMin: target.repsMin,
  repsMax: target.repsMax,
  sets: Array.from({ length: sets }, blankSet),
});

/**
 * A workout ready to log: one empty row per target set. Rows fill from Previous when ticked, not
 * before. A member's first workout ever is capped at `maxSets` an exercise.
 */
export function fromWorkout(
  workout: { name: string; exercises: PlanExercise[] },
  origin: Origin,
  options: { now: Date; firstSession: boolean; maxSets: number },
): LiveSession {
  return {
    id: newId(),
    name: workout.name,
    ...origin,
    startedAt: options.now.toISOString(),
    notes: '',
    exercises: workout.exercises.map(({ exerciseId, ...target }) =>
      blankExercise(exerciseId, target, options.firstSession ? Math.min(target.sets, options.maxSets) : target.sets),
    ),
  };
}

/** A workout with nothing in it yet, named "Workout", belonging to no plan. */
export function emptySession(now: Date): LiveSession {
  return fromWorkout({ name: 'Workout', exercises: [] }, { userWorkoutId: null, userProgramId: null, programId: null }, {
    now,
    firstSession: false,
    maxSets: 0,
  });
}

/** Adds an exercise at the end, with its target sets, empty. */
export function addExercise(live: LiveSession, exerciseId: string, target: Target): LiveSession {
  return { ...live, exercises: [...live.exercises, blankExercise(exerciseId, target)] };
}

/**
 * Puts another exercise in this one's place. Its rows stay (as many as were there) but empty,
 * since the last one's weights don't carry over; it takes the new targets.
 */
export function replaceExercise(live: LiveSession, exIndex: number, exerciseId: string, target: Target): LiveSession {
  const exercises = live.exercises.map((exercise, index) =>
    index === exIndex ? blankExercise(exerciseId, target, exercise.sets.length || target.sets) : exercise,
  );
  return { ...live, exercises };
}
