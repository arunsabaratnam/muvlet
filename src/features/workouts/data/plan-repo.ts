import { newId } from '@/lib/db/id';
import type { Db } from '@/lib/db/types';

import type { BuiltPlan, BuiltWorkout, PlanExercise } from '../domain/build-plan';
import type { Reason } from '../domain/reasons';
import type { PlanWorkout } from '../domain/schedule';

/** A workout in the person's plan, with its exercises in order. */
export type ActiveWorkout = PlanWorkout & {
  exercises: (PlanExercise & { id: string })[];
  /** When it was last changed: a workout edited during a session isn't overwritten by default. */
  updatedAt: string;
};

/** The plan the person is on: their own rows, which they can edit. */
export type ActivePlan = {
  id: string;
  /** The plan it came from; null for one built from scratch. */
  programId: string | null;
  name: string;
  /** When the person started it: the week strip doesn't count days before this as missed. */
  startedAt: string;
  /** Why it was picked, as worked out once when it was made. */
  reasons: Reason[];
  workouts: ActiveWorkout[];
};

type ProgramRow = { id: string; program_id: string | null; name: string; reason_codes: string; started_at: string };
type WorkoutRow = { id: string; position: number; name: string; updated_at: string };
type ExerciseRow = {
  id: string;
  workout_id: string;
  exercise_id: string;
  sets: number;
  reps_min: number;
  reps_max: number;
  rest_seconds: number;
};

const now = () => new Date().toISOString();

function readReasons(json: string): Reason[] {
  try {
    const value = JSON.parse(json);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/** The active plan (the one not ended), or null before a plan is chosen. */
export async function getActivePlan(db: Db): Promise<ActivePlan | null> {
  const program = await db.getFirstAsync<ProgramRow>(
    'SELECT id, program_id, name, reason_codes, started_at FROM user_program WHERE ended_at IS NULL AND deleted_at IS NULL ORDER BY started_at DESC LIMIT 1',
  );
  if (!program) return null;
  const workouts = await db.getAllAsync<WorkoutRow>(
    'SELECT id, position, name, updated_at FROM user_workout WHERE user_program_id = ? AND deleted_at IS NULL ORDER BY position',
    program.id,
  );
  const exercises = workouts.length
    ? await db.getAllAsync<ExerciseRow>(
        `SELECT * FROM user_workout_exercise WHERE workout_id IN (${workouts.map(() => '?').join(', ')}) ORDER BY position`,
        ...workouts.map((w) => w.id),
      )
    : [];
  return {
    id: program.id,
    programId: program.program_id,
    name: program.name,
    startedAt: program.started_at,
    reasons: readReasons(program.reason_codes),
    workouts: workouts.map((w) => ({
      id: w.id,
      position: w.position,
      name: w.name,
      updatedAt: w.updated_at,
      exercises: exercises
        .filter((e) => e.workout_id === w.id)
        .map((e) => ({
          id: e.id,
          exerciseId: e.exercise_id,
          sets: e.sets,
          repsMin: e.reps_min,
          repsMax: e.reps_max,
          restSeconds: e.rest_seconds,
        })),
    })),
  };
}

async function insertExercises(db: Db, workoutId: string, exercises: PlanExercise[]) {
  for (const [position, e] of exercises.entries()) {
    await db.runAsync(
      'INSERT INTO user_workout_exercise (id, workout_id, position, exercise_id, sets, reps_min, reps_max, rest_seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      newId(),
      workoutId,
      position,
      e.exerciseId,
      e.sets,
      e.repsMin,
      e.repsMax,
      e.restSeconds,
    );
  }
}

async function insertWorkout(db: Db, planId: string, position: number, name: string, exercises: PlanExercise[]) {
  const id = newId();
  const at = now();
  await db.runAsync(
    'INSERT INTO user_workout (id, user_program_id, position, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    id,
    planId,
    position,
    name,
    at,
    at,
  );
  await insertExercises(db, id, exercises);
  return id;
}

async function insertWorkouts(db: Db, planId: string, workouts: BuiltWorkout[]) {
  for (const [position, w] of workouts.entries()) await insertWorkout(db, planId, position, w.name, w.exercises);
}

/** Starts a plan from one built for the person, ending the one they were on. */
export async function startPlan(db: Db, built: BuiltPlan): Promise<string> {
  const id = newId();
  const at = now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE user_program SET ended_at = ?, updated_at = ? WHERE ended_at IS NULL AND deleted_at IS NULL',
      at,
      at,
    );
    await db.runAsync(
      'INSERT INTO user_program (id, program_id, name, content_version, reason_codes, started_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      built.programId,
      built.name,
      built.contentVersion,
      JSON.stringify(built.reasons),
      at,
      at,
      at,
    );
    await insertWorkouts(db, id, built.workouts);
  });
  return id;
}

/** Puts the plan back to a freshly built one, keeping its place in history. */
export async function resetPlan(db: Db, planId: string, built: BuiltPlan): Promise<void> {
  const at = now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE user_workout SET deleted_at = ?, updated_at = ? WHERE user_program_id = ? AND deleted_at IS NULL',
      at,
      at,
      planId,
    );
    await db.runAsync(
      'UPDATE user_program SET program_id = ?, name = ?, content_version = ?, reason_codes = ?, updated_at = ? WHERE id = ?',
      built.programId,
      built.name,
      built.contentVersion,
      JSON.stringify(built.reasons),
      at,
      planId,
    );
    await insertWorkouts(db, planId, built.workouts);
  });
}

export async function renamePlan(db: Db, planId: string, name: string): Promise<void> {
  await db.runAsync('UPDATE user_program SET name = ?, updated_at = ? WHERE id = ?', name, now(), planId);
}

async function workoutIds(db: Db, planId: string) {
  const rows = await db.getAllAsync<{ id: string }>(
    'SELECT id FROM user_workout WHERE user_program_id = ? AND deleted_at IS NULL ORDER BY position',
    planId,
  );
  return rows.map((r) => r.id);
}

/** Writes positions 0, 1, 2… in the given order. */
async function renumber(db: Db, ids: string[]) {
  const at = now();
  for (const [position, id] of ids.entries()) {
    await db.runAsync('UPDATE user_workout SET position = ?, updated_at = ? WHERE id = ?', position, at, id);
  }
}

async function planOf(db: Db, workoutId: string) {
  const row = await db.getFirstAsync<{ user_program_id: string }>('SELECT user_program_id FROM user_workout WHERE id = ?', workoutId);
  if (!row) throw new Error(`No workout ${workoutId}`);
  return row.user_program_id;
}

/** Adds an empty workout at the end of the plan. */
export async function addWorkout(db: Db, planId: string, name: string): Promise<string> {
  let id = '';
  await db.withTransactionAsync(async () => {
    id = await appendWorkout(db, planId, name, []);
  });
  return id;
}

/** `addWorkout` with exercises, for use inside a caller's transaction. */
export async function appendWorkout(db: Db, planId: string, name: string, exercises: PlanExercise[]): Promise<string> {
  return insertWorkout(db, planId, (await workoutIds(db, planId)).length, name, exercises);
}

export async function renameWorkout(db: Db, id: string, name: string): Promise<void> {
  await db.runAsync('UPDATE user_workout SET name = ?, updated_at = ? WHERE id = ?', name, now(), id);
}

/** Copies a workout with its exercises to the end of the plan. */
export async function duplicateWorkout(db: Db, id: string): Promise<string> {
  let copy = '';
  await db.withTransactionAsync(async () => {
    const planId = await planOf(db, id);
    const source = await db.getFirstAsync<{ name: string }>('SELECT name FROM user_workout WHERE id = ?', id);
    const exercises = await db.getAllAsync<ExerciseRow>(
      'SELECT * FROM user_workout_exercise WHERE workout_id = ? ORDER BY position',
      id,
    );
    copy = await insertWorkout(
      db,
      planId,
      (await workoutIds(db, planId)).length,
      `${source!.name} copy`,
      exercises.map((e) => ({
        exerciseId: e.exercise_id,
        sets: e.sets,
        repsMin: e.reps_min,
        repsMax: e.reps_max,
        restSeconds: e.rest_seconds,
      })),
    );
  });
  return copy;
}

/** Hides a workout (kept for history and sync) and closes the gap in the order. */
export async function deleteWorkout(db: Db, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    const planId = await planOf(db, id);
    const at = now();
    await db.runAsync('UPDATE user_workout SET deleted_at = ?, updated_at = ? WHERE id = ?', at, at, id);
    await renumber(db, await workoutIds(db, planId));
  });
}

/** Moves a workout to `toIndex` in the plan's order. */
export async function moveWorkout(db: Db, id: string, toIndex: number): Promise<void> {
  await db.withTransactionAsync(async () => {
    const ids = (await workoutIds(db, await planOf(db, id))).filter((other) => other !== id);
    ids.splice(Math.max(0, Math.min(toIndex, ids.length)), 0, id);
    await renumber(db, ids);
  });
}

/** Replaces a workout's exercises with these, in this order. */
export async function saveWorkoutExercises(db: Db, workoutId: string, exercises: PlanExercise[]): Promise<void> {
  await db.withTransactionAsync(() => replaceWorkoutExercises(db, workoutId, exercises));
}

/** `saveWorkoutExercises` for use inside a caller's transaction. */
export async function replaceWorkoutExercises(db: Db, workoutId: string, exercises: PlanExercise[]): Promise<void> {
  await db.runAsync('DELETE FROM user_workout_exercise WHERE workout_id = ?', workoutId);
  await insertExercises(db, workoutId, exercises);
  await db.runAsync('UPDATE user_workout SET updated_at = ? WHERE id = ?', now(), workoutId);
}
