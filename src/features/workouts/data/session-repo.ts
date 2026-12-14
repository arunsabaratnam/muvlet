import type { Db } from '@/lib/db/types';

import type { LoggedSession, LoggedSet, SetKind } from '../domain/history';
import type { LiveExercise, LiveSession } from './types';

/** Starting a second workout while one is in progress. */
export class ActiveSessionError extends Error {
  constructor() {
    super('A workout is already in progress');
    this.name = 'ActiveSessionError';
  }
}

type SessionRow = {
  id: string;
  name: string;
  user_program_id: string | null;
  user_workout_id: string | null;
  program_id: string | null;
  started_at: string;
  finished_at: string | null;
  notes: string;
};

type SetRow = {
  id: string;
  session_id: string;
  exercise_position: number;
  exercise_id: string;
  set_index: number;
  kind: SetKind;
  weight_kg: number | null;
  entered_unit: 'lb' | 'kg' | null;
  reps: number | null;
  duration_seconds: number | null;
  done_at: string | null;
  reps_min: number | null;
  reps_max: number | null;
  rest_seconds: number | null;
};

const now = () => new Date().toISOString();

async function setsOf(db: Db, sessionIds: string[]): Promise<SetRow[]> {
  if (!sessionIds.length) return [];
  return db.getAllAsync<SetRow>(
    `SELECT * FROM workout_set WHERE session_id IN (${sessionIds.map(() => '?').join(', ')}) ORDER BY exercise_position, set_index`,
    ...sessionIds,
  );
}

/** The workout in progress, or null. */
export async function getLiveSession(db: Db): Promise<LiveSession | null> {
  const row = await db.getFirstAsync<SessionRow>(
    'SELECT * FROM workout_session WHERE finished_at IS NULL AND deleted_at IS NULL ORDER BY started_at DESC LIMIT 1',
  );
  if (!row) return null;
  const exercises: LiveExercise[] = [];
  for (const set of await setsOf(db, [row.id])) {
    const exercise = (exercises[set.exercise_position] ??= {
      exerciseId: set.exercise_id,
      restSeconds: set.rest_seconds ?? 0,
      repsMin: set.reps_min ?? 0,
      repsMax: set.reps_max ?? 0,
      sets: [],
    });
    exercise.sets.push({
      id: set.id,
      kind: set.kind,
      weightKg: set.weight_kg,
      enteredUnit: set.entered_unit,
      reps: set.reps,
      durationSeconds: set.duration_seconds,
      doneAt: set.done_at,
    });
  }
  return {
    id: row.id,
    name: row.name,
    userWorkoutId: row.user_workout_id,
    userProgramId: row.user_program_id,
    programId: row.program_id,
    startedAt: row.started_at,
    notes: row.notes,
    // Positions are written 0, 1, 2…, so there are no gaps.
    exercises: exercises.filter(Boolean),
  };
}

/** Starts a workout. Refuses a second while one is in progress. */
export async function startLiveSession(db: Db, live: LiveSession): Promise<void> {
  await db.withTransactionAsync(async () => {
    const other = await db.getFirstAsync<{ id: string }>(
      'SELECT id FROM workout_session WHERE finished_at IS NULL AND deleted_at IS NULL',
    );
    if (other) throw new ActiveSessionError();
    const at = now();
    await db.runAsync(
      `INSERT INTO workout_session (id, name, user_program_id, user_workout_id, program_id, started_at, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      live.id,
      live.name,
      live.userProgramId,
      live.userWorkoutId,
      live.programId,
      live.startedAt,
      live.notes,
      at,
      at,
    );
    await writeSets(db, live);
  });
}

/**
 * Saves the workout in progress: its name, notes and all its sets, replaced in one transaction, so
 * a crash keeps everything up to the last change. Only while it's in progress: a save that lands
 * after the workout was finished or thrown away changes nothing.
 */
export async function saveLiveSession(db: Db, live: LiveSession): Promise<void> {
  await db.withTransactionAsync(async () => {
    const { changes } = await db.runAsync(
      'UPDATE workout_session SET name = ?, notes = ?, updated_at = ? WHERE id = ? AND finished_at IS NULL AND deleted_at IS NULL',
      live.name,
      live.notes,
      now(),
      live.id,
    );
    if (changes) await writeSets(db, live);
  });
}

async function writeSets(db: Db, live: LiveSession) {
  await db.runAsync('DELETE FROM workout_set WHERE session_id = ?', live.id);
  for (const [position, exercise] of live.exercises.entries()) {
    for (const [index, set] of exercise.sets.entries()) {
      await db.runAsync(
        `INSERT INTO workout_set (id, session_id, exercise_position, exercise_id, set_index, kind, weight_kg, entered_unit, reps,
           duration_seconds, done_at, reps_min, reps_max, rest_seconds)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        set.id,
        live.id,
        position,
        exercise.exerciseId,
        index,
        set.kind,
        set.weightKg,
        set.enteredUnit,
        set.reps,
        set.durationSeconds,
        set.doneAt,
        exercise.repsMin,
        exercise.repsMax,
        exercise.restSeconds,
      );
    }
  }
}

/** Ends the workout in progress, with its notes. One statement, so it can join a bigger transaction. */
export async function finishSession(db: Db, id: string, notes: string, finishedAt: string): Promise<void> {
  await db.runAsync(
    'UPDATE workout_session SET finished_at = ?, notes = ?, updated_at = ? WHERE id = ?',
    finishedAt,
    notes,
    now(),
    id,
  );
}

/** Throws a workout away: deleted outright, sets first, so it leaves nothing behind to sync. */
export async function discardSession(db: Db, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM workout_set WHERE session_id = ?', id);
    await db.runAsync('DELETE FROM workout_session WHERE id = ?', id);
  });
}

/** Every finished workout, newest first, with its sets. */
export async function listFinished(db: Db): Promise<LoggedSession[]> {
  const rows = await db.getAllAsync<SessionRow & { finished_at: string }>(
    'SELECT * FROM workout_session WHERE finished_at IS NOT NULL AND deleted_at IS NULL ORDER BY finished_at DESC',
  );
  const sets = await setsOf(
    db,
    rows.map((r) => r.id),
  );
  const bySession = new Map<string, LoggedSet[]>();
  for (const s of sets) {
    const list = bySession.get(s.session_id) ?? [];
    list.push({
      exerciseId: s.exercise_id,
      exercisePosition: s.exercise_position,
      setIndex: s.set_index,
      kind: s.kind,
      weightKg: s.weight_kg,
      enteredUnit: s.entered_unit,
      reps: s.reps,
      durationSeconds: s.duration_seconds,
      doneAt: s.done_at,
    });
    bySession.set(s.session_id, list);
  }
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    notes: r.notes,
    programId: r.program_id,
    userProgramId: r.user_program_id,
    userWorkoutId: r.user_workout_id,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    sets: bySession.get(r.id) ?? [],
  }));
}
