import { prepareDb } from '@/lib/db/prepare';
import { createTestDb } from '@/lib/db/test-db';

import type { BuiltPlan } from '../domain/build-plan';
import {
  addWorkout,
  deleteWorkout,
  duplicateWorkout,
  getActivePlan,
  moveWorkout,
  renamePlan,
  renameWorkout,
  resetPlan,
  saveWorkoutExercises,
  startPlan,
} from './plan-repo';

const ex = (exerciseId: string, sets = 3) => ({ exerciseId, sets, repsMin: 8, repsMax: 12, restSeconds: 120 });
const built: BuiltPlan = {
  programId: 'full-body-starter',
  name: 'Full Body Starter',
  contentVersion: 1,
  reasons: [{ code: 'days', days: 3 }, { code: 'limit', area: 'Knees' }],
  workouts: [
    { name: 'Full body A', short: 'A', exercises: [ex('dumbbell-box-squat'), ex('dumbbell-bench-press')] },
    { name: 'Full body B', short: 'B', exercises: [ex('leg-press'), ex('close-grip-pulldown'), ex('bicep-curl', 2)] },
  ],
};

async function db() {
  const d = await createTestDb();
  await prepareDb(d);
  return d;
}

test('starting a plan saves it as the person’s own rows, in order', async () => {
  const d = await db();
  const id = await startPlan(d, built);
  const plan = await getActivePlan(d);
  expect(plan).toMatchObject({ id, programId: 'full-body-starter', name: 'Full Body Starter', reasons: built.reasons });
  expect(Number.isNaN(Date.parse(plan!.startedAt))).toBe(false);
  expect(plan!.workouts.map((w) => [w.name, w.position])).toEqual([['Full body A', 0], ['Full body B', 1]]);
  expect(plan!.workouts[1].exercises.map(({ id: _id, ...e }) => e)).toEqual(built.workouts[1].exercises);
});

test('no plan yet reads as null', async () => {
  expect(await getActivePlan(await db())).toBeNull();
});

test('a second plan ends the first; the new one is active', async () => {
  const d = await db();
  const first = await startPlan(d, built);
  const second = await startPlan(d, { ...built, programId: 'push-pull-legs', name: 'Push, Pull, Legs' });
  expect((await getActivePlan(d))!.id).toBe(second);
  expect(await d.getFirstAsync<{ ended_at: string | null }>('SELECT ended_at FROM user_program WHERE id = ?', first)).not.toEqual({ ended_at: null });
});

test('moving B to the top reorders the workouts', async () => {
  const d = await db();
  await startPlan(d, built);
  const b = (await getActivePlan(d))!.workouts[1];
  await moveWorkout(d, b.id, 0);
  expect((await getActivePlan(d))!.workouts.map((w) => [w.name, w.position])).toEqual([['Full body B', 0], ['Full body A', 1]]);
});

test('deleting a workout hides it and closes the gap', async () => {
  const d = await db();
  await startPlan(d, built);
  const a = (await getActivePlan(d))!.workouts[0];
  await deleteWorkout(d, a.id);
  expect((await getActivePlan(d))!.workouts.map((w) => [w.name, w.position])).toEqual([['Full body B', 0]]);
});

test('adding, renaming and duplicating workouts', async () => {
  const d = await db();
  const planId = await startPlan(d, built);
  const added = await addWorkout(d, planId, 'Arms');
  await renameWorkout(d, added, 'Arms day');
  const copy = await duplicateWorkout(d, (await getActivePlan(d))!.workouts[1].id);
  const plan = (await getActivePlan(d))!;
  expect(plan.workouts.map((w) => w.name)).toEqual(['Full body A', 'Full body B', 'Arms day', 'Full body B copy']);
  expect(plan.workouts.find((w) => w.id === copy)!.exercises.map((e) => e.exerciseId)).toEqual([
    'leg-press',
    'close-grip-pulldown',
    'bicep-curl',
  ]);
});

test('saving a workout’s exercises replaces them', async () => {
  const d = await db();
  await startPlan(d, built);
  const a = (await getActivePlan(d))!.workouts[0];
  await saveWorkoutExercises(d, a.id, [ex('leg-press', 4)]);
  expect((await getActivePlan(d))!.workouts[0].exercises.map(({ id: _id, ...e }) => e)).toEqual([ex('leg-press', 4)]);
});

test('renaming the plan and resetting it to a freshly built one', async () => {
  const d = await db();
  const planId = await startPlan(d, built);
  await renamePlan(d, planId, 'My plan');
  await deleteWorkout(d, (await getActivePlan(d))!.workouts[0].id);
  expect((await getActivePlan(d))!.name).toBe('My plan');
  await resetPlan(d, planId, built);
  const plan = (await getActivePlan(d))!;
  expect(plan.id).toBe(planId);
  expect(plan.name).toBe('Full Body Starter');
  expect(plan.workouts.map((w) => w.name)).toEqual(['Full body A', 'Full body B']);
});
