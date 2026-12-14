import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { noonOf, today, useToday } from '@/features/nutrition/log/dates';
import { useNutritionSettings } from '@/features/nutrition/settings-store';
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
import { addExercise, emptySession, fromWorkout, replaceExercise, rowsToKeep } from '../logger/model';
import type { PickResult, PickTarget } from './pick';
import * as plans from './plan-repo';
import type { ActivePlan } from './plan-repo';
import { skipRest } from './rest-timer';
import * as sessionsRepo from './session-repo';
import { ActiveSessionError } from './session-repo';
import type { LiveSession } from './types';

export type { PickResult, PickTarget } from './pick';

export type WorkoutsStore = {
  content: Content;
  profile: Profile;
  plan: ActivePlan | null;
  /** Finished workouts, newest first. */
  sessions: LoggedSession[];
  /** The workout in progress, or null. */
  live: LiveSession | null;
  schedule: Schedule;
  /**
   * Today's workout, the one every screen shows as today's: one finished today on this plan,
   * or else the next. `finishedAt` when it's done.
   */
  today: { workoutId: string | null; done: boolean; finishedAt?: string; isTrainingDay: boolean };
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

  /**
   * The library's pick mode: `begin`, then `finish` with the ids chosen (then go back). Picks for
   * the live workout apply at once; picks for a plan workout wait for its edit screen to `take`
   * them into its unsaved changes (with `applyPick`).
   */
  pick: {
    target: PickTarget | null;
    begin(target: PickTarget): void;
    finish(ids: string[]): Promise<void>;
    take(workoutId: string): PickResult | null;
    /**
     * An open edit screen hears picks for its workout as they're made, instead of taking them
     * later. Returns the way to stop listening.
     */
    listen(workoutId: string, heard: (result: PickResult) => void): () => void;
  };

  /** Starts a workout from the plan, a plan's day tried once, or an empty one. */
  startSession(from: { workoutId: string } | { programId: string; dayId: string } | 'empty'): Promise<LiveSession>;
  /**
   * Changes the live workout and saves it, so closing the app loses nothing. The change is applied
   * to the latest live workout, so changes made in quick succession all land; after the workout
   * is finished or thrown away it does nothing.
   */
  updateLive(change: (was: LiveSession) => LiveSession): Promise<void>;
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

const Context = createContext<WorkoutsStore | null>(null);

/** The plan, the workouts done and the one in progress, read from the database and kept fresh. */
export function WorkoutsProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const { answers, saveDays } = useNutritionSettings();
  const { finished } = useOnboardingFinished();
  const version = useDbVersion(TABLES);
  const day = useToday();

  const [data, setData] = useState<Loaded | null>(null);
  const [live, setLive] = useState<LiveSession | null | undefined>(undefined);
  const [target, setTarget] = useState<PickTarget | null>(null);
  // Picks for a plan workout's edit screen, taken once.
  const picked = useRef<PickResult | null>(null);
  const pickListeners = useRef(new Map<string, (result: PickResult) => void>());
  const listenForPicks = useCallback((workoutId: string, heard: (result: PickResult) => void) => {
    pickListeners.current.set(workoutId, heard);
    return () => {
      if (pickListeners.current.get(workoutId) === heard) pickListeners.current.delete(workoutId);
    };
  }, []);
  // Reads can overlap (an action's own and the change signal's): only the latest one lands.
  const latest = useRef(0);
  const autoBuilt = useRef(false);
  // The live workout as of the last change, for actions made from an older render.
  const liveNow = useRef<LiveSession | null>(null);
  const putLive = useCallback((next: LiveSession | null) => {
    liveNow.current = next;
    setLive(next);
  }, []);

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
        if (current) putLive(found);
      });
    return () => {
      current = false;
    };
  }, [db, putLive]);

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

  const updateLive: WorkoutsStore['updateLive'] = async (change) => {
    const was = liveNow.current;
    if (!was) return;
    const next = change(was);
    putLive(next);
    try {
      await sessionsRepo.saveLiveSession(db, next);
    } catch (error) {
      // Show what's really saved, not a change that wasn't.
      const stored = await sessionsRepo.getLiveSession(db).catch(() => was);
      if (liveNow.current === next) putLive(stored);
      throw error;
    }
  };

  const finishPick = async (ids: string[]) => {
    const exercises = ids.map((id) => content.exercise(id)).filter((e) => e !== undefined);
    const picking = target;
    setTarget(null);
    if (picking?.kind === 'live') {
      await updateLive((was) =>
        exercises.reduce((next, e) => addExercise(next, e.id, targetFor(e, profile, content)), was),
      );
    } else if (picking?.kind === 'swap-live' && exercises[0]) {
      const to = exercises[0];
      await updateLive((was) => {
        const row = was.exercises[picking.exIndex];
        if (!row) return was;
        const from = { exerciseId: row.exerciseId, sets: row.sets.length, repsMin: row.repsMin, repsMax: row.repsMax, restSeconds: row.restSeconds };
        return replaceExercise(was, picking.exIndex, to.id, swapTarget(from, to, profile, content));
      });
    } else if (picking?.kind === 'workout' || picking?.kind === 'swap-workout') {
      const result = { target: picking, ids: exercises.map((e) => e.id) };
      const heard = pickListeners.current.get(picking.workoutId);
      if (heard) heard(result);
      else picked.current = result;
    }
  };

  const takePick = (workoutId: string) => {
    const result = picked.current;
    if (result?.target.workoutId !== workoutId) return null;
    picked.current = null;
    return result;
  };

  const startSession: WorkoutsStore['startSession'] = async (from) => {
    if (liveNow.current) throw new ActiveSessionError();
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
    await sessionsRepo.startLiveSession(db, session);
    putLive(session);
    return session;
  };

  const schedule = scheduleOf({
    workouts: plan?.workouts ?? [],
    userProgramId: plan?.id ?? null,
    days: profile.days,
    sessions,
    now: noonOf(day),
    startedAt: plan?.startedAt ?? null,
  });
  // A plan workout finished today stays today's, though the schedule has moved on to the next.
  const doneToday = plan
    ? sessions.find(
        (s) => today(new Date(s.startedAt)) === day && s.userProgramId === plan.id && plan.workouts.some((w) => w.id === s.userWorkoutId),
      )
    : undefined;

  const store: WorkoutsStore = {
    content,
    profile,
    plan,
    sessions,
    live,
    schedule,
    today: {
      workoutId: doneToday?.userWorkoutId ?? schedule.next?.id ?? null,
      done: doneToday !== undefined,
      ...(doneToday ? { finishedAt: doneToday.finishedAt } : {}),
      isTrainingDay: schedule.isTrainingDay,
    },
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
    setDays: (mondayFirst) => saveDays([...new Set(mondayFirst.map(toSundayFirst))].sort((a, b) => a - b)),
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

    pick: { target, begin: setTarget, finish: finishPick, take: takePick, listen: listenForPicks },

    startSession,
    updateLive,
    finishSession: async ({ notes, updateWorkout, saveAsWorkout }) => {
      const done = liveNow.current;
      if (!done) return;
      const workout = plan?.workouts.find((w) => w.id === done.userWorkoutId);
      // A member's first workout ever was capped; the plan keeps its own sets.
      const cap = sessions.length === 0 ? content.config.firstSessionMaxSets : undefined;
      // All or nothing: the session ends and the plan changes together.
      await db.withTransactionAsync(async () => {
        await sessionsRepo.finishSession(db, done.id, notes, new Date().toISOString());
        if (updateWorkout && workout) await plans.replaceWorkoutExercises(db, workout.id, rowsToKeep(done, workout.exercises, cap));
        if (saveAsWorkout && plan) await plans.appendWorkout(db, plan.id, saveAsWorkout, rowsToKeep(done, []));
      });
      putLive(null);
      // Its rest ends with it, so no "Rest done" arrives after the workout is saved.
      await skipRest(db).catch(() => {});
      // Saved either way; a failed re-read is put right by the next one.
      await refresh().catch(() => {});
      notifyChanged(TABLES);
    },
    discardSession: async () => {
      const done = liveNow.current;
      if (!done) return;
      await sessionsRepo.discardSession(db, done.id);
      putLive(null);
      await skipRest(db).catch(() => {});
      await write(async () => {}, SESSION_TABLES);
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
