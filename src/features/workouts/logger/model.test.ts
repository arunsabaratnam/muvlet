import { addExercise, emptySession, fromWorkout, replaceExercise } from './model';

const workout = {
  name: 'Full body B',
  exercises: [
    { exerciseId: 'leg-press', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 120 },
    { exerciseId: 'bicep-curl', sets: 2, repsMin: 10, repsMax: 15, restSeconds: 60 },
  ],
};
const origin = { userWorkoutId: 'wb', userProgramId: 'plan', programId: 'full-body-starter' };
const now = new Date('2026-12-14T23:00:00.000Z');

test('a workout starts with one empty set per target set', () => {
  const live = fromWorkout(workout, origin, { now, firstSession: false, maxSets: 2 });
  expect(live).toMatchObject({ name: 'Full body B', startedAt: now.toISOString(), notes: '', ...origin });
  expect(live.exercises.map((e) => [e.exerciseId, e.sets.length, e.repsMin, e.repsMax, e.restSeconds])).toEqual([
    ['leg-press', 3, 10, 12, 120],
    ['bicep-curl', 2, 10, 15, 60],
  ]);
  expect(live.exercises[0].sets[0]).toMatchObject({ kind: 'normal', weightKg: null, reps: null, doneAt: null });
  expect(new Set(live.exercises.flatMap((e) => e.sets.map((s) => s.id))).size).toBe(5);
});

test('a member’s first workout ever is capped at 2 sets an exercise', () => {
  const live = fromWorkout(workout, origin, { now, firstSession: true, maxSets: 2 });
  expect(live.exercises.map((e) => e.sets.length)).toEqual([2, 2]);
});

test('an empty workout has no exercises and belongs to no plan', () => {
  expect(emptySession(now)).toMatchObject({ name: 'Workout', exercises: [], userWorkoutId: null, userProgramId: null, programId: null });
});

test('an added exercise gets its target sets, empty', () => {
  const live = addExercise(emptySession(now), 'lateral-raise', { sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 });
  expect(live.exercises.map((e) => [e.exerciseId, e.sets.length, e.repsMin, e.restSeconds])).toEqual([['lateral-raise', 3, 8, 90]]);
  expect(live.exercises[0].sets.every((s) => s.doneAt === null && s.reps === null)).toBe(true);
});

test('replacing an exercise keeps its rows, clears what was typed and takes the new targets', () => {
  const live = fromWorkout(workout, origin, { now, firstSession: false, maxSets: 2 });
  live.exercises[0].sets[0] = { ...live.exercises[0].sets[0], reps: 12, doneAt: now.toISOString() };
  const swapped = replaceExercise(live, 0, 'dumbbell-squat', { sets: 4, repsMin: 8, repsMax: 12, restSeconds: 120 });
  expect(swapped.exercises[0]).toMatchObject({ exerciseId: 'dumbbell-squat', repsMin: 8, repsMax: 12, restSeconds: 120 });
  expect(swapped.exercises[0].sets.map((s) => [s.reps, s.doneAt])).toEqual([[null, null], [null, null], [null, null]]);
  expect(swapped.exercises[1]).toBe(live.exercises[1]);
});
