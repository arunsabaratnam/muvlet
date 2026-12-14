import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { noonOf, useToday } from '@/features/nutrition/log/dates';
import { useNutritionSettings } from '@/features/nutrition/settings-store';
import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { useOnboardingFinished } from '@/features/onboarding/finished';
import { notifyChanged, useDbVersion } from '@/lib/db/changes';
import { useDb } from '@/lib/db/context';
import type { Db } from '@/lib/db/types';

import { content } from '../content';
import type { Content } from '../content/types';
import { buildPlan, swapTarget, targetFor, type BuiltPlan, type PlanExercise } from '../domain/build-plan';
import type { LoggedSession } from '../domain/history';
import { workoutPoints } from '../domain/points';
import { profileOf, type Profile } from '../domain/profile';
import { recommend } from '../domain/recommend';
import { schedule as scheduleOf, type Schedule } from '../domain/schedule';
import { toSundayFirst } from '../domain/weekdays';
import { addExercise, emptySession, fromWorkout, replaceExercise } from '../logger/model';
import * as plans from './plan-repo';
import type { ActivePlan } from './plan-repo';
import * as sessionsRepo from './session-repo';
import { ActiveSessionError } from './session-repo';
import type { LiveSession } from './types';

/** What the exercise library is picking for: the live workout, a plan workout, or a swap in either. */
export type PickTarget =
  | { kind: 'live' }
  | { kind: 'workout'; workoutId: string }
  | { kind: 'swap-live'; exIndex: number }
  | { kind: 'swap-workout'; workoutExerciseId: string };

export type WorkoutsStore = {
  content: Content;
  profile: Profile;
  plan: ActivePlan | null;
  /** Finished workouts, newest first. */
  sessions: LoggedSession[];
  /** The workout in progress, or null. */
  live: LiveSession | null;
  schedule: Schedule;
  points: number;

  startPlan(built: BuiltPlan): Promise<void>;
  /** Starts another plan from the catalogue, built for this person. */
  switchPlan(programId: string): Promise<void>;
  /** Puts the plan back as it was first built. */
  resetPlan(): Promise<void>;
  renamePlan(name: string): Promise<void>;
  /** Training days, Monday-first. Saved in the onboarding answers, so Food's targets follow. */
  setDays(mondayFirst: number[]): Promise<void>;
  addWorkout(name: string): Promise<string>;
  renameWorkout(id: string, name: string): Promise<void>;
  duplicateWorkout(id: string): Promise<string>;
  deleteWorkout(id: string): Promise<void>;
  moveWorkout(id: string, toIndex: number): Promise<void>;
  saveWorkoutExercises(workoutId: string, exercises: PlanExercise[]): Promise<void>;

  /** The library's pick mode: `begin`, then `finish` with the ids chosen (then go back). */
  pick: { target: PickTarget | null; begin(target: PickTarget): void; finish(ids: string[]): Promise<void> };

  /** Starts a workout from the plan, a plan's day tried once, or an empty one. */
  startSession(from: { workoutId: string } | { programId: string; dayId: string } | 'empty'): Promise<LiveSession>;
  /** Saves the live workout after every change, so closing the app loses nothing. */
  updateLive(live: LiveSession): Promise<void>;
  finishSession(options: { notes: string; updateWorkout: boolean; saveAsWorkout?: string }): Promise<void>;
  discardSession(): Promise<void>;
};

const PLAN_TABLES = ['user_program', 'user_workout', 'user_workout_exercise'];
const SESSION_TABLES = ['workout_session', 'workout_set'];
const TABLES = [...PLAN_TABLES, ...SESSION_TABLES];

type Loaded = { plan: ActivePlan | null; sessions: LoggedSession[]; unread?: true };

async function readAll(db: Db): Promise<Loaded> {
  const [plan, sessions] = await Promise.all([plans.getActivePlan(db), sessionsRepo.listFinished(db)]);
  return { plan, sessions };
}

/** A live workout's exercises as plan rows: working sets only, since plan rows hold no kinds. */
const asPlanExercises = (live: LiveSession): PlanExercise[] =>
  live.exercises.map((e) => ({
    exerciseId: e.exerciseId,
    sets: Math.max(1, e.sets.filter((s) => s.kind !== 'warmup').length),
    repsMin: e.repsMin,
    repsMax: e.repsMax,
    restSeconds: e.restSeconds,
  }));

const Context = createContext<WorkoutsStore | null>(null);

/** The plan, the workouts done and the one in progress, read from the database and kept fresh. */
export function WorkoutsProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const { answers, saveAnswers } = useNutritionSettings();
  const { finished } = useOnboardingFinished();
  const version = useDbVersion(TABLES);
  const day = useToday();

  const [data, setData] = useState<Loaded | null>(null);
  const [live, setLive] = useState<LiveSession | null | undefined>(undefined);
  const [target, setTarget] = useState<PickTarget | null>(null);
  // Reads can overlap (an action's own and the change signal's): only the latest one lands.
  const latest = useRef(0);
  const autoBuilt = useRef(false);

  const refresh = useCallback(async () => {
    const mine = ++latest.current;
    const loaded = await readAll(db);
    if (mine === latest.current) setData(loaded);
  }, [db]);

  useEffect(() => {
    // A database that can't be read shouldn't stop the app; marked unread, no plan is built over it.
    refresh().catch(() => setData((was) => was ?? { plan: null, sessions: [], unread: true }));
  }, [refresh, version]);

  useEffect(() => {
    let current = true;
    sessionsRepo
      .getLiveSession(db)
      .catch(() => null)
      .then((found) => {
        if (current) setLive(found);
      });
    return () => {
      current = false;
    };
  }, [db]);

  const profile = profileOf(answers, content);

  // Installs from before plans existed: once onboarding is done, build the plan their answers pick.
  // Not during onboarding, which saves after every question.
  useEffect(() => {
    if (!data || data.unread || data.plan || !answers || !finished || autoBuilt.current) return;
    autoBuilt.current = true;
    const me = profileOf(answers, content);
    const { program, reasons } = recommend(me, content);
    plans
      .startPlan(db, buildPlan(program, me, content, reasons))
      .then(refresh)
      .then(() => notifyChanged(PLAN_TABLES))
      .catch(() => {
        autoBuilt.current = false;
      });
  }, [data, answers, finished, db, refresh]);

  if (!data || live === undefined) return null;

  const { plan, sessions } = data;

  /** Runs a write, then re-reads and tells other readers. */
  async function write<T>(task: () => Promise<T>, tables = PLAN_TABLES): Promise<T> {
    const result = await task();
    await refresh();
    notifyChanged(tables);
    return result;
  }

  /** The plan's reasons apply only to the plan they were worked out for. */
  const built = (programId: string) => {
    const program = content.program(programId);
    if (!program) throw new Error(`No plan "${programId}"`);
    const picked = recommend(profile, content);
    return buildPlan(program, profile, content, picked.program.id === programId ? picked.reasons : []);
  };

  const updateLive = async (next: LiveSession) => {
    setLive(next);
    await sessionsRepo.saveLiveSession(db, next);
  };

  const workoutRows = (workoutId: string) =>
    (plan?.workouts.find((w) => w.id === workoutId)?.exercises ?? []).map(({ id: _id, ...e }) => e);

  const finishPick = async (ids: string[]) => {
    const exercises = ids.map((id) => content.exercise(id)).filter((e) => e !== undefined);
    if (target?.kind === 'live' && live) {
      let next = live;
      for (const e of exercises) next = addExercise(next, e.id, targetFor(e, profile, content));
      await updateLive(next);
    } else if (target?.kind === 'swap-live' && live && exercises[0]) {
      const was = live.exercises[target.exIndex];
      if (was) {
        const from = { exerciseId: was.exerciseId, sets: was.sets.length, repsMin: was.repsMin, repsMax: was.repsMax, restSeconds: was.restSeconds };
        await updateLive(replaceExercise(live, target.exIndex, exercises[0].id, swapTarget(from, exercises[0], profile, content)));
      }
    } else if (target?.kind === 'workout') {
      const added = exercises.map((e) => ({ exerciseId: e.id, ...targetFor(e, profile, content) }));
      const workoutId = target.workoutId;
      await write(() => plans.saveWorkoutExercises(db, workoutId, [...workoutRows(workoutId), ...added]));
    } else if (target?.kind === 'swap-workout' && exercises[0]) {
      const rowId = target.workoutExerciseId;
      const workout = plan?.workouts.find((w) => w.exercises.some((e) => e.id === rowId));
      if (workout) {
        const rows = workout.exercises.map(({ id, ...row }) =>
          id === rowId ? { exerciseId: exercises[0].id, ...swapTarget(row, exercises[0], profile, content) } : row,
        );
        await write(() => plans.saveWorkoutExercises(db, workout.id, rows));
      }
    }
    setTarget(null);
  };

  const startSession: WorkoutsStore['startSession'] = async (from) => {
    if (live) throw new ActiveSessionError();
    const now = new Date();
    const options = { now, firstSession: sessions.length === 0, maxSets: content.config.firstSessionMaxSets };
    let session: LiveSession;
    if (from === 'empty') {
      session = emptySession(now);
    } else if ('workoutId' in from) {
      const workout = plan?.workouts.find((w) => w.id === from.workoutId);
      if (!plan || !workout) throw new Error(`No workout ${from.workoutId} in the plan`);
      const exercises = workout.exercises.map(({ id: _id, ...e }) => e);
      session = fromWorkout({ name: workout.name, exercises }, { userWorkoutId: workout.id, userProgramId: plan.id, programId: plan.programId }, options);
    } else {
      const program = content.program(from.programId);
      const index = program?.days.findIndex((d) => d.id === from.dayId) ?? -1;
      if (!program || index < 0) throw new Error(`No day ${from.dayId} in ${from.programId}`);
      const workout = buildPlan(program, profile, content).workouts[index];
      session = fromWorkout(workout, { userWorkoutId: null, userProgramId: null, programId: program.id }, options);
    }
    await sessionsRepo.saveLiveSession(db, session);
    setLive(session);
    return session;
  };

  const store: WorkoutsStore = {
    content,
    profile,
    plan,
    sessions,
    live,
    schedule: scheduleOf({
      workouts: plan?.workouts ?? [],
      userProgramId: plan?.id ?? null,
      days: profile.days,
      sessions,
      now: noonOf(day),
      startedAt: plan?.startedAt ?? null,
    }),
    points: workoutPoints(sessions.length, plan !== null),

    startPlan: (next) => write(async () => void (await plans.startPlan(db, next))),
    switchPlan: (programId) => write(async () => void (await plans.startPlan(db, built(programId)))),
    resetPlan: async () => {
      if (!plan?.programId) return;
      const { programId, id } = plan;
      await write(() => plans.resetPlan(db, id, built(programId)));
    },
    renamePlan: async (name) => {
      if (!plan) return;
      const { id } = plan;
      await write(() => plans.renamePlan(db, id, name));
    },
    setDays: (mondayFirst) =>
      saveAnswers({ ...(answers ?? DEFAULT_ANSWERS), days: mondayFirst.map(toSundayFirst).sort((a, b) => a - b) }),
    addWorkout: async (name) => {
      if (!plan) throw new Error('No plan to add a workout to');
      const { id } = plan;
      return write(() => plans.addWorkout(db, id, name));
    },
    renameWorkout: (id, name) => write(() => plans.renameWorkout(db, id, name)),
    duplicateWorkout: (id) => write(() => plans.duplicateWorkout(db, id)),
    deleteWorkout: (id) => write(() => plans.deleteWorkout(db, id)),
    moveWorkout: (id, toIndex) => write(() => plans.moveWorkout(db, id, toIndex)),
    saveWorkoutExercises: (workoutId, exercises) => write(() => plans.saveWorkoutExercises(db, workoutId, exercises)),

    pick: { target, begin: setTarget, finish: finishPick },

    startSession,
    updateLive,
    finishSession: async ({ notes, updateWorkout, saveAsWorkout }) => {
      if (!live) return;
      const done = live;
      const rows = asPlanExercises(done);
      await write(async () => {
        await sessionsRepo.finishSession(db, done.id, notes, new Date().toISOString());
        const inPlan = plan?.workouts.some((w) => w.id === done.userWorkoutId);
        if (updateWorkout && inPlan && done.userWorkoutId) await plans.saveWorkoutExercises(db, done.userWorkoutId, rows);
        if (saveAsWorkout && plan) {
          const id = await plans.addWorkout(db, plan.id, saveAsWorkout);
          await plans.saveWorkoutExercises(db, id, rows);
        }
      }, TABLES);
      setLive(null);
    },
    discardSession: async () => {
      if (!live) return;
      const { id } = live;
      await write(() => sessionsRepo.discardSession(db, id), SESSION_TABLES);
      setLive(null);
    },
  };

  return <Context value={store}>{children}</Context>;
}

export function useWorkouts(): WorkoutsStore {
  const store = use(Context);
  if (!store) throw new Error('useWorkouts must be used inside WorkoutsProvider');
  return store;
}

/** The store, or null where there isn't one (screens rendered on their own in tests). */
export function useOptionalWorkouts(): WorkoutsStore | null {
  return use(Context);
}
