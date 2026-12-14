import { KG_PER_LB } from '@/features/onboarding/answers';
import { newId } from '@/lib/db/id';

import type { Content } from '../content/types';
import type { LiveExercise, LiveSession, LiveSet } from '../data/types';
import type { PlanExercise } from '../domain/build-plan';
import { previousSets, volumeKg, type LoggedSession, type SetKind } from '../domain/history';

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

// ─── Sets ──────────────────────────────────────────────────────────────────

type Unit = 'lb' | 'kg';

/** Changes one exercise; the others are left as they are (same objects). */
function withExercise(live: LiveSession, exIndex: number, change: (exercise: LiveExercise) => LiveExercise | null): LiveSession {
  const exercises = live.exercises.flatMap((exercise, index) => {
    if (index !== exIndex) return [exercise];
    const next = change(exercise);
    return next ? [next] : [];
  });
  return { ...live, exercises };
}

function withSet(live: LiveSession, exIndex: number, setIndex: number, change: (set: LiveSet) => LiveSet): LiveSession {
  return withExercise(live, exIndex, (exercise) => ({
    ...exercise,
    sets: exercise.sets.map((set, index) => (index === setIndex ? change(set) : set)),
  }));
}

/** "+ Add set": a copy of the last row's values, not done. */
export function addSet(live: LiveSession, exIndex: number): LiveSession {
  return withExercise(live, exIndex, (exercise) => {
    const last = exercise.sets.at(-1);
    const copy: LiveSet = last ? { ...last, id: newId(), kind: 'normal', doneAt: null } : blankSet();
    return { ...exercise, sets: [...exercise.sets, copy] };
  });
}

/** Removes a set. An exercise exists only through its sets, so the last set takes it with it. */
export function deleteSet(live: LiveSession, exIndex: number, setIndex: number): LiveSession {
  return withExercise(live, exIndex, (exercise) => {
    const sets = exercise.sets.filter((_, index) => index !== setIndex);
    return sets.length ? { ...exercise, sets } : null;
  });
}

const KINDS: SetKind[] = ['normal', 'warmup', 'drop', 'failure'];

/** Tapping the set number: normal → warm-up → drop → failure → normal. */
export function cycleKind(live: LiveSession, exIndex: number, setIndex: number): LiveSession {
  return withSet(live, exIndex, setIndex, (set) => ({ ...set, kind: KINDS[(KINDS.indexOf(set.kind) + 1) % KINDS.length] }));
}

/** What was typed in a cell. Weights are kept in kg, with the unit they were typed in. */
export function setValue(
  live: LiveSession,
  exIndex: number,
  setIndex: number,
  field: 'weight' | 'reps' | 'duration',
  value: number | null,
  unit: Unit,
): LiveSession {
  return withSet(live, exIndex, setIndex, (set) => {
    if (field === 'reps') return { ...set, reps: value };
    if (field === 'duration') return { ...set, durationSeconds: value };
    if (value === null) return { ...set, weightKg: null, enteredUnit: null };
    return { ...set, weightKg: unit === 'lb' ? value * KG_PER_LB : value, enteredUnit: unit };
  });
}

/**
 * Ticks a set done. Blank cells take what the placeholders show: last time's set at the same place
 * among the working sets, else the bottom of the target range. A weighted set with no weight and
 * nothing to fall back on isn't ticked: it asks for the weight instead.
 */
export function tickSet(
  live: LiveSession,
  exIndex: number,
  setIndex: number,
  ctx: { history: LoggedSession[]; unit: Unit; now: Date; content: Content },
): { live: LiveSession; focus?: 'weight' } {
  const exercise = live.exercises[exIndex];
  const set = exercise?.sets[setIndex];
  if (!exercise || !set) return { live };
  const loadType = ctx.content.exercise(exercise.exerciseId)?.loadType ?? 'weight-reps';
  // Warm-ups have no previous; working sets line up with last time's working sets in order.
  const ordinal = exercise.sets.slice(0, setIndex).filter((s) => s.kind !== 'warmup').length;
  const previous = set.kind === 'warmup' ? undefined : previousSets(exercise.exerciseId, ctx.history)[ordinal];
  const doneAt = ctx.now.toISOString();

  if (loadType === 'duration') {
    const durationSeconds = set.durationSeconds ?? previous?.durationSeconds ?? exercise.repsMin;
    return { live: withSet(live, exIndex, setIndex, (s) => ({ ...s, durationSeconds, doneAt })) };
  }
  const reps = set.reps ?? previous?.reps ?? exercise.repsMin;
  if (loadType !== 'weight-reps') {
    return { live: withSet(live, exIndex, setIndex, (s) => ({ ...s, reps, doneAt })) };
  }
  const weightKg = set.weightKg ?? previous?.weightKg ?? null;
  if (weightKg === null) return { live, focus: 'weight' };
  const enteredUnit = set.weightKg !== null ? set.enteredUnit : (previous?.enteredUnit ?? ctx.unit);
  return { live: withSet(live, exIndex, setIndex, (s) => ({ ...s, weightKg, enteredUnit, reps, doneAt })) };
}

/** Unticks a set, keeping what was entered. */
export function untickSet(live: LiveSession, exIndex: number, setIndex: number): LiveSession {
  return withSet(live, exIndex, setIndex, (set) => ({ ...set, doneAt: null }));
}

// ─── Exercises ─────────────────────────────────────────────────────────────

export function moveExercise(live: LiveSession, exIndex: number, toIndex: number): LiveSession {
  const exercises = [...live.exercises];
  const [moved] = exercises.splice(exIndex, 1);
  if (!moved) return live;
  exercises.splice(Math.max(0, Math.min(toIndex, exercises.length)), 0, moved);
  return { ...live, exercises };
}

export function removeExercise(live: LiveSession, exIndex: number): LiveSession {
  return { ...live, exercises: live.exercises.filter((_, index) => index !== exIndex) };
}

/** A new rest time for one exercise, from its ⋯ menu. */
export function setRest(live: LiveSession, exIndex: number, restSeconds: number): LiveSession {
  return withExercise(live, exIndex, (exercise) => ({ ...exercise, restSeconds }));
}

// ─── Totals and differences ────────────────────────────────────────────────

const isWorking = (set: LiveSet) => set.kind !== 'warmup';

/** The header's numbers. Warm-ups count toward neither set count. */
export function totals(live: LiveSession): {
  volumeKg: number;
  setsDone: number;
  setsPlanned: number;
  exerciseNumber: number;
  exerciseCount: number;
} {
  const sets = live.exercises.flatMap((exercise, exercisePosition) =>
    exercise.sets.map((set, setIndex) => ({ ...set, exerciseId: exercise.exerciseId, exercisePosition, setIndex })),
  );
  const working = sets.filter(isWorking);
  const up = live.exercises.findIndex((exercise) => exercise.sets.some((set) => set.doneAt === null));
  return {
    volumeKg: volumeKg(sets),
    setsDone: working.filter((set) => set.doneAt !== null).length,
    setsPlanned: working.length,
    exerciseNumber: up < 0 ? live.exercises.length : up + 1,
    exerciseCount: live.exercises.length,
  };
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

/** Rows keyed by the n-th time their exercise appears, so the same exercise twice is two rows. */
function keyed<T extends { exerciseId: string }>(list: T[]) {
  const seen = new Map<string, number>();
  return list.map((item) => {
    const n = seen.get(item.exerciseId) ?? 0;
    seen.set(item.exerciseId, n + 1);
    return { key: `${item.exerciseId}#${n}`, item };
  });
}

/**
 * The workout's rows to keep after "Update {workout}": what was done, in its order and targets.
 * Plan rows hold working sets only. On a first workout capped at `cap` sets, an exercise done at
 * the cap keeps the plan's own sets: the cap was the app's choice, not the person's.
 */
export function rowsToKeep(live: LiveSession, planned: PlanExercise[], cap?: number): PlanExercise[] {
  const plan = new Map(keyed(planned).map(({ key, item }) => [key, item]));
  return keyed(live.exercises).map(({ key, item }) => {
    const working = item.sets.filter(isWorking).length;
    const was = plan.get(key);
    const capped = cap !== undefined && was !== undefined && working === Math.min(was.sets, cap);
    return {
      exerciseId: item.exerciseId,
      sets: capped ? was.sets : Math.max(1, working),
      repsMin: item.repsMin,
      repsMax: item.repsMax,
      restSeconds: item.restSeconds,
    };
  });
}

/**
 * How the workout done differs from the workout in the plan, as one short line ("Set added to
 * Leg press, and 2 more changes"), or null when it doesn't. `cap` is the first workout's set cap,
 * which isn't a change the person made.
 */
export function differsFrom(live: LiveSession, workout: { exercises: PlanExercise[] }, content: Content, cap?: number): string | null {
  const name = (id: string) => content.exercise(id)?.name ?? id;
  const planned = keyed(workout.exercises);
  const done = keyed(live.exercises);
  const plannedKeys = new Set(planned.map((p) => p.key));
  const doneKeys = new Set(done.map((d) => d.key));
  const changes: string[] = [];

  done.forEach(({ key, item }, position) => {
    const plan = planned.find((p) => p.key === key)?.item;
    if (!plan) {
      const was = planned[position];
      changes.push(was && !doneKeys.has(was.key) ? `${name(was.item.exerciseId)} swapped for ${name(item.exerciseId)}` : `${name(item.exerciseId)} added`);
      return;
    }
    const expected = cap ? Math.min(plan.sets, cap) : plan.sets;
    const working = item.sets.filter(isWorking).length;
    const warmups = item.sets.length - working;
    if (working > expected) changes.push(`${plural(working - expected, 'Set', 'sets')} added to ${name(item.exerciseId)}`);
    if (working < expected) changes.push(`${plural(expected - working, 'Set', 'sets')} removed from ${name(item.exerciseId)}`);
    if (warmups) changes.push(`${plural(warmups, 'Warm-up set', 'warm-up sets')} added to ${name(item.exerciseId)}`);
    if (item.restSeconds !== plan.restSeconds) changes.push(`Rest changed for ${name(item.exerciseId)}`);
  });
  planned.forEach(({ key, item }, position) => {
    const swapped = done[position] && !plannedKeys.has(done[position].key);
    if (!doneKeys.has(key) && !swapped) changes.push(`${name(item.exerciseId)} removed`);
  });
  const order = (list: { key: string }[], other: Set<string>) => list.map((x) => x.key).filter((k) => other.has(k)).join();
  if (order(planned, doneKeys) !== order(done, plannedKeys)) changes.push('Exercises reordered');

  if (!changes.length) return null;
  const more = changes.length - 1;
  const first = changes[0].charAt(0).toUpperCase() + changes[0].slice(1);
  return more ? `${first}, and ${more} more change${more === 1 ? '' : 's'}` : first;
}

/** The live workout as it will be saved, finished at `finishedAt`: for bests and history. */
export function asLogged(live: LiveSession, finishedAt: string): LoggedSession {
  return {
    id: live.id,
    name: live.name,
    notes: live.notes,
    programId: live.programId,
    userProgramId: live.userProgramId,
    userWorkoutId: live.userWorkoutId,
    startedAt: live.startedAt,
    finishedAt,
    sets: live.exercises.flatMap((exercise, exercisePosition) =>
      exercise.sets.map((set, setIndex) => ({
        exerciseId: exercise.exerciseId,
        exercisePosition,
        setIndex,
        kind: set.kind,
        weightKg: set.weightKg,
        enteredUnit: set.enteredUnit,
        reps: set.reps,
        durationSeconds: set.durationSeconds,
        doneAt: set.doneAt,
      })),
    ),
  };
}
