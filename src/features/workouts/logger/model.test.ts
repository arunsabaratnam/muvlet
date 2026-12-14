import { KG_PER_LB } from '@/features/onboarding/answers';

import { content } from '../content';
import { displayWeight, type LoggedSession, type SetKind } from '../domain/history';
import {
  addExercise,
  addSet,
  cycleKind,
  deleteSet,
  differsFrom,
  emptySession,
  fromWorkout,
  moveExercise,
  removeExercise,
  replaceExercise,
  rowsToKeep,
  setValue,
  tickSet,
  totals,
  untickSet,
} from './model';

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

// Task 15: the logger's rules.
const lbs = (pounds: number) => pounds * KG_PER_LB;
const ctx = (history: LoggedSession[] = [], unit: 'lb' | 'kg' = 'lb') => ({ history, unit, now, content });
const logged = (exerciseId: string, sets: [number | null, number | null][], kind: SetKind = 'normal'): LoggedSession => ({
  id: `h-${exerciseId}`,
  name: 'Before',
  notes: '',
  programId: null,
  userProgramId: null,
  userWorkoutId: null,
  startedAt: '2026-12-10T18:00:00.000Z',
  finishedAt: '2026-12-10T18:45:00.000Z',
  sets: sets.map(([pounds, reps], setIndex) => ({
    exerciseId,
    exercisePosition: 0,
    setIndex,
    kind,
    weightKg: pounds === null ? null : lbs(pounds),
    enteredUnit: pounds === null ? null : 'lb',
    reps,
    durationSeconds: null,
    doneAt: '2026-12-10T18:10:00.000Z',
  })),
});
const one = (exerciseId: string, sets = 3, repsMin = 10) =>
  fromWorkout({ name: 'W', exercises: [{ exerciseId, sets, repsMin, repsMax: repsMin + 2, restSeconds: 90 }] }, origin, {
    now,
    firstSession: false,
    maxSets: 2,
  });

test('tick: a blank set takes last time’s weight and reps', () => {
  const { live, focus } = tickSet(one('leg-press'), 0, 0, ctx([logged('leg-press', [[60, 10]])]));
  expect(focus).toBeUndefined();
  expect(live.exercises[0].sets[0]).toMatchObject({ reps: 10, enteredUnit: 'lb', doneAt: now.toISOString() });
  expect(live.exercises[0].sets[0].weightKg).toBeCloseTo(lbs(60), 6);
});

test('tick: blank reps with no previous take the bottom of the range', () => {
  let live = one('leg-press');
  live = setValue(live, 0, 1, 'weight', 100, 'lb');
  const ticked = tickSet(live, 0, 1, ctx()).live.exercises[0].sets[1];
  expect(ticked).toMatchObject({ reps: 10, enteredUnit: 'lb' });
  expect(ticked.doneAt).not.toBeNull();
});

test('tick: a weight set with nothing to fall back on asks for the weight and stays undone', () => {
  const start = one('leg-press');
  const { live, focus } = tickSet(start, 0, 0, ctx());
  expect(focus).toBe('weight');
  expect(live.exercises[0].sets[0].doneAt).toBeNull();
});

test('tick: a bodyweight set needs reps only', () => {
  const { live, focus } = tickSet(one('push-up'), 0, 0, ctx());
  expect(focus).toBeUndefined();
  expect(live.exercises[0].sets[0]).toMatchObject({ weightKg: null, reps: 10 });
  expect(live.exercises[0].sets[0].doneAt).not.toBeNull();
});

test('tick: a timed set takes its seconds', () => {
  const { live } = tickSet(one('forearm-plank', 3, 20), 0, 0, ctx());
  expect(live.exercises[0].sets[0]).toMatchObject({ durationSeconds: 20, reps: null });
});

test('tick: previous lines up over working sets, so a warm-up first doesn’t shift it', () => {
  let live = addSet(one('leg-press', 2), 0);
  live = cycleKind(live, 0, 0);
  const history = [logged('leg-press', [[100, 12], [100, 9]])];
  const ticked = tickSet(live, 0, 1, ctx(history)).live.exercises[0].sets[1];
  expect(ticked.reps).toBe(12);
  expect(tickSet(live, 0, 2, ctx(history)).live.exercises[0].sets[2].reps).toBe(9);
});

test('untick clears the time, keeping what was entered', () => {
  const ticked = tickSet(one('push-up'), 0, 0, ctx()).live;
  expect(untickSet(ticked, 0, 0).exercises[0].sets[0]).toMatchObject({ reps: 10, doneAt: null });
});

test('kinds cycle normal → warm-up → drop → failure → normal', () => {
  let live = one('leg-press');
  const kinds: string[] = [];
  for (let i = 0; i < 4; i++) {
    live = cycleKind(live, 0, 0);
    kinds.push(live.exercises[0].sets[0].kind);
  }
  expect(kinds).toEqual(['warmup', 'drop', 'failure', 'normal']);
});

test('+ Add set copies the last row, not done', () => {
  let live = setValue(one('leg-press', 1), 0, 0, 'weight', 50, 'kg');
  live = setValue(live, 0, 0, 'reps', 8, 'kg');
  live = tickSet(live, 0, 0, ctx([], 'kg')).live;
  const added = addSet(live, 0).exercises[0].sets[1];
  expect(added).toMatchObject({ kind: 'normal', weightKg: 50, enteredUnit: 'kg', reps: 8, doneAt: null });
  expect(added.id).not.toBe(live.exercises[0].sets[0].id);
});

test('deleting the last set removes the exercise', () => {
  const live = fromWorkout(workout, origin, { now, firstSession: false, maxSets: 2 });
  let next = deleteSet(live, 1, 0);
  expect(next.exercises[1].sets).toHaveLength(1);
  next = deleteSet(next, 1, 0);
  expect(next.exercises.map((e) => e.exerciseId)).toEqual(['leg-press']);
});

test('exercises move and are removed', () => {
  const live = fromWorkout(workout, origin, { now, firstSession: false, maxSets: 2 });
  expect(moveExercise(live, 1, 0).exercises.map((e) => e.exerciseId)).toEqual(['bicep-curl', 'leg-press']);
  expect(removeExercise(live, 0).exercises.map((e) => e.exerciseId)).toEqual(['bicep-curl']);
});

test('totals: working sets only, and which exercise is up', () => {
  let live = addSet(one('leg-press', 3), 0);
  live = cycleKind(live, 0, 0);
  live = setValue(live, 0, 0, 'weight', 45, 'lb');
  live = setValue(live, 0, 0, 'reps', 10, 'lb');
  live = tickSet(live, 0, 0, ctx()).live;
  [12, 11, 10].forEach((reps, i) => {
    live = setValue(live, 0, i + 1, 'weight', 130, 'lb');
    live = setValue(live, 0, i + 1, 'reps', reps, 'lb');
    live = tickSet(live, 0, i + 1, ctx()).live;
  });
  live = addExercise(live, 'bicep-curl', { sets: 2, repsMin: 10, repsMax: 15, restSeconds: 60 });
  const t = totals(live);
  expect(t).toMatchObject({ setsDone: 3, setsPlanned: 5, exerciseNumber: 2, exerciseCount: 2 });
  expect(t.volumeKg).toBeCloseTo(130 * KG_PER_LB * 33, 4);
});

test('differences from the workout, in a short line', () => {
  const plan = { exercises: [{ exerciseId: 'close-grip-pulldown', sets: 2, repsMin: 10, repsMax: 12, restSeconds: 90 }] };
  const live = fromWorkout({ name: 'B', exercises: plan.exercises }, origin, { now, firstSession: false, maxSets: 2 });
  expect(differsFrom(live, plan, content)).toBeNull();
  const warm = cycleKind(addSet(live, 0), 0, 2);
  expect(differsFrom(warm, plan, content)).toBe('Warm-up set added to Close-grip pulldown');
  expect(differsFrom(addSet(live, 0), plan, content)).toBe('Set added to Close-grip pulldown');
  expect(differsFrom(deleteSet(live, 0, 0), plan, content)).toBe('Set removed from Close-grip pulldown');
  const more = addExercise(addSet(live, 0), 'bicep-curl', { sets: 2, repsMin: 10, repsMax: 15, restSeconds: 60 });
  expect(differsFrom(more, plan, content)).toBe('Set added to Close-grip pulldown, and 1 more change');
  expect(differsFrom(replaceExercise(live, 0, 'lat-pulldown', plan.exercises[0]), plan, content)).toBe('Close-grip pulldown swapped for Lat pulldown');
});

test('a first workout capped at 2 sets isn’t a difference', () => {
  const plan = { exercises: [{ exerciseId: 'leg-press', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90 }] };
  const live = fromWorkout({ name: 'A', exercises: plan.exercises }, origin, { now, firstSession: true, maxSets: 2 });
  expect(differsFrom(live, plan, content, 2)).toBeNull();
});

test('a kg user’s previous typed in lb reads back to one decimal', () => {
  const before = logged('leg-press', [[45, 10]]);
  before.sets[0].weightKg = 20.412;
  const set = tickSet(one('leg-press'), 0, 0, ctx([before], 'kg')).live.exercises[0].sets[0];
  expect(displayWeight(set.weightKg!, 'kg', set.enteredUnit)).toBe(20.4);
});

test('rows kept after a first workout: the cap isn’t a change, real changes are', () => {
  const planned = [
    { exerciseId: 'leg-press', sets: 4, repsMin: 10, repsMax: 12, restSeconds: 120 },
    { exerciseId: 'lat-pulldown', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 120 },
  ];
  const live = fromWorkout({ name: 'A', exercises: planned }, origin, { now, firstSession: true, maxSets: 2 });
  const rested = { ...live, exercises: [live.exercises[0], { ...live.exercises[1], restSeconds: 90 }] };
  expect(rowsToKeep(rested, planned, 2)).toEqual([
    { exerciseId: 'leg-press', sets: 4, repsMin: 10, repsMax: 12, restSeconds: 120 },
    { exerciseId: 'lat-pulldown', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 },
  ]);
  // A set added on top of the cap is kept as done: 3.
  expect(rowsToKeep(addSet(live, 0), planned, 2)[0].sets).toBe(3);
  // No cap: what was done is what's kept; warm-ups don't count.
  const later = fromWorkout({ name: 'A', exercises: planned }, origin, { now, firstSession: false, maxSets: 2 });
  expect(rowsToKeep(cycleKind(addSet(later, 1), 1, 3), planned).map((r) => r.sets)).toEqual([4, 3]);
});
