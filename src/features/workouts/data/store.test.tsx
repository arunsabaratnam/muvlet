import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { deriveSettings } from '@/features/nutrition/settings';
import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { DEFAULT_ANSWERS, type Answers } from '@/features/onboarding/answers';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { loadAnswers, saveAnswers } from '@/features/onboarding/saved-answers';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { prepareDb } from '@/lib/db/prepare';
import { serialized } from '@/lib/db/serial';
import { createTestDb } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { content } from '../content';
import { buildPlan } from '../domain/build-plan';
import { profileOf } from '../domain/profile';
import { recommend } from '../domain/recommend';
import { loadRest, startRest } from './rest-timer';
import { ActiveSessionError, getLiveSession, startLiveSession } from './session-repo';
import { WorkoutsProvider, useWorkouts, type WorkoutsStore } from './store';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

const ANSWERS: Answers = {
  ...DEFAULT_ANSWERS,
  goal: 'Get stronger',
  experience: 'Tried it a few times',
  place: 'Gym',
  days: [1, 3, 5],
  sex: 'Male',
  aboutDone: true,
  age: 30,
};

let store: WorkoutsStore;
function Probe() {
  const workouts = useWorkouts();
  useEffect(() => {
    store = workouts;
  });
  return <Text>{`plan ${workouts.plan?.name ?? 'none'} · sessions ${workouts.sessions.length} · live ${workouts.live ? workouts.live.name : 'none'}`}</Text>;
}

async function setup({ answers = ANSWERS, finished = true, plan = true, wrap = (d: Db) => d } = {}) {
  const raw = await createTestDb();
  await prepareDb(raw);
  // Transactions one at a time, as in the app.
  const db = wrap(serialized(raw));
  if (answers) await saveAnswers(raw, answers);
  if (finished) await setJson(raw, FINISHED_KEY, true);
  if (plan && !finished) throw new Error('a plan needs onboarding finished');
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            <Probe />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  if (plan) await screen.findByText(/^plan Full Body Starter/);
  return raw;
}

const count = async (db: Db, table: string) => (await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))!.n;

test('an existing install with answers and no plan gets one, once', async () => {
  const db = await setup();
  const profile = profileOf(ANSWERS, content);
  expect(store.plan!.programId).toBe(recommend(profile, content).program.id);
  expect(store.plan!.reasons).toEqual(recommend(profile, content).reasons);
  expect(await count(db, 'user_program')).toBe(1);
});

test('no plan is built while onboarding is unfinished', async () => {
  const db = await setup({ finished: false, plan: false });
  await act(async () => {});
  expect(screen.getByText(/^plan none/)).toBeOnTheScreen();
  expect(await count(db, 'user_program')).toBe(0);
});

test('setting days saves them Sunday-first, and more days raise calories', async () => {
  const db = await setup();
  await act(() => store.setDays([0, 2, 4]));
  expect((await loadAnswers(db))!.days).toEqual([1, 3, 5]);
  const three = deriveSettings((await loadAnswers(db))!, {}).targets!.calories!;
  await act(() => store.setDays([0, 1, 3, 4]));
  expect((await loadAnswers(db))!.days).toEqual([1, 2, 4, 5]);
  expect(deriveSettings((await loadAnswers(db))!, {}).targets!.calories!).toBeGreaterThan(three);
  expect(store.profile.days).toEqual([0, 1, 3, 4]);
});

test('starting a workout gives one empty row per target set, capped at 2 the first time', async () => {
  await setup();
  const a = store.plan!.workouts[0];
  await act(async () => {
    await store.startSession({ workoutId: a.id });
  });
  expect(store.live!.exercises.map((e) => [e.exerciseId, e.sets.length])).toEqual(a.exercises.map((e) => [e.exerciseId, Math.min(e.sets, 2)]));
  expect(store.live).toMatchObject({ name: a.name, userWorkoutId: a.id, userProgramId: store.plan!.id });
  await act(() => store.finishSession({ notes: '', updateWorkout: false }));
  const b = store.plan!.workouts[1];
  await act(async () => {
    await store.startSession({ workoutId: b.id });
  });
  expect(store.live!.exercises.map((e) => e.sets.length)).toEqual(b.exercises.map((e) => e.sets));
});

test('a second workout can’t start while one is live', async () => {
  await setup();
  await act(async () => {
    await store.startSession('empty');
  });
  await expect(store.startSession('empty')).rejects.toBeInstanceOf(ActiveSessionError);
});

test('editing the plan mid-workout leaves the live workout as it was', async () => {
  await setup();
  const a = store.plan!.workouts[0];
  await act(async () => {
    await store.startSession({ workoutId: a.id });
  });
  const before = store.live!.exercises;
  await act(() => store.saveWorkoutExercises(a.id, [a.exercises[0]]));
  expect(store.plan!.workouts[0].exercises).toHaveLength(1);
  expect(store.live!.exercises).toEqual(before);
});

test('finishing with "update the workout" saves the new set count to the plan', async () => {
  const db = await setup();
  const a = store.plan!.workouts[0];
  await act(async () => {
    await store.startSession({ workoutId: a.id });
  });
  const live = store.live!;
  const first = live.exercises[0];
  const extra = [1, 2].map((n) => ({ ...first.sets[0], id: `extra-${n}` }));
  await act(() => store.updateLive((was) => ({ ...was, exercises: [{ ...first, sets: [...first.sets, ...extra] }, ...was.exercises.slice(1)] })));
  await act(() => store.finishSession({ notes: 'Good', updateWorkout: true }));
  const row = await db.getFirstAsync<{ sets: number }>(
    'SELECT sets FROM user_workout_exercise WHERE workout_id = ? AND position = 0',
    a.id,
  );
  expect(row!.sets).toBe(4);
  expect(store.live).toBeNull();
  expect(store.sessions[0]).toMatchObject({ notes: 'Good', userWorkoutId: a.id });
  expect(store.schedule.next!.id).toBe(store.plan!.workouts[1].id);
  expect(store.points).toBe(250);
});

test('an empty workout saved as a workout joins the plan', async () => {
  await setup();
  await act(async () => {
    await store.startSession('empty');
  });
  await act(() => store.pick.begin({ kind: 'live' }));
  await act(() => store.pick.finish(['lateral-raise', 'bicep-curl']));
  expect(store.pick.target).toBeNull();
  expect(store.live!.exercises.map((e) => e.exerciseId)).toEqual(['lateral-raise', 'bicep-curl']);
  await act(() => store.finishSession({ notes: '', updateWorkout: false, saveAsWorkout: 'Arms' }));
  const arms = store.plan!.workouts.at(-1)!;
  expect(arms.name).toBe('Arms');
  expect(arms.exercises.map((e) => e.exerciseId)).toEqual(['lateral-raise', 'bicep-curl']);
});

test('picking for a plan workout hands the ids to its edit screen, once, without saving', async () => {
  const db = await setup();
  const a = store.plan!.workouts[0];
  const before = await count(db, 'user_workout_exercise');
  await act(() => store.pick.begin({ kind: 'workout', workoutId: a.id }));
  await act(() => store.pick.finish(['forearm-plank']));
  expect(await count(db, 'user_workout_exercise')).toBe(before);
  expect(store.pick.target).toBeNull();
  expect(store.pick.take(a.id)).toEqual({ target: { kind: 'workout', workoutId: a.id }, ids: ['forearm-plank'] });
  expect(store.pick.take(a.id)).toBeNull();
});

test('swapping in the live workout replaces that exercise', async () => {
  await setup();
  await act(async () => {
    await store.startSession({ workoutId: store.plan!.workouts[0].id });
  });
  await act(() => store.pick.begin({ kind: 'swap-live', exIndex: 0 }));
  await act(() => store.pick.finish(['dumbbell-squat']));
  expect(store.live!.exercises[0].exerciseId).toBe('dumbbell-squat');
});

test('the live workout is back after the app restarts', async () => {
  const db = await createTestDb();
  await prepareDb(db);
  await saveAnswers(db, ANSWERS);
  await setJson(db, FINISHED_KEY, true);
  await startLiveSession(db, {
    id: 'live',
    name: 'Workout',
    userWorkoutId: null,
    userProgramId: null,
    programId: null,
    startedAt: new Date().toISOString(),
    notes: '',
    exercises: [],
  });
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            <Probe />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  expect(await screen.findByText(/live Workout$/)).toBeOnTheScreen();
});

test('switching plans and resetting build from the catalogue', async () => {
  await setup();
  await act(() => store.switchPlan('push-pull-legs'));
  expect(store.plan!.programId).toBe('push-pull-legs');
  const ppl = buildPlan(content.program('push-pull-legs')!, store.profile, content);
  await act(() => store.deleteWorkout(store.plan!.workouts[0].id));
  await act(() => store.resetPlan());
  expect(store.plan!.workouts.map((w) => w.name)).toEqual(ppl.workouts.map((w) => w.name));
});

test('discarding and starting again from one handler works', async () => {
  await setup();
  await act(async () => {
    await store.startSession('empty');
  });
  await act(async () => {
    const s = store;
    await s.discardSession();
    await s.startSession({ workoutId: s.plan!.workouts[0].id });
  });
  expect(store.live!.name).toBe(store.plan!.workouts[0].name);
});

test('two changes made from one render both land', async () => {
  const db = await setup();
  await act(async () => {
    await store.startSession('empty');
  });
  await act(async () => {
    const s = store;
    await Promise.all([s.updateLive((was) => ({ ...was, notes: 'Felt strong' })), s.updateLive((was) => ({ ...was, name: 'Arms' }))]);
  });
  expect(store.live).toMatchObject({ notes: 'Felt strong', name: 'Arms' });
  expect(await getLiveSession(db)).toMatchObject({ notes: 'Felt strong', name: 'Arms' });
});

test('a save that lands after the workout was thrown away does nothing', async () => {
  const db = await setup();
  await act(async () => {
    await store.startSession('empty');
  });
  const stale = store;
  await act(() => stale.discardSession());
  await act(() => stale.updateLive((was) => ({ ...was, name: 'Ghost' })));
  expect(store.live).toBeNull();
  expect(await getLiveSession(db)).toBeNull();
});

test('finishing or discarding ends the rest that was running', async () => {
  const db = await setup();
  await act(async () => {
    await store.startSession('empty');
  });
  await startRest(db, 90, 'leg-press', new Date());
  await act(() => store.finishSession({ notes: '', updateWorkout: false }));
  expect(await loadRest(db)).toBeNull();
  await act(async () => {
    await store.startSession('empty');
  });
  await startRest(db, 90, 'leg-press', new Date());
  await act(() => store.discardSession());
  expect(await loadRest(db)).toBeNull();
});

test('a finish that fails partway changes nothing', async () => {
  let armed = false;
  const db = await setup({
    wrap: (d) => ({
      ...d,
      runAsync: (sql, ...params) =>
        armed && sql.includes('INSERT INTO user_workout_exercise') ? Promise.reject(new Error('disk I/O error')) : d.runAsync(sql, ...params),
      withTransactionAsync: (task) => d.withTransactionAsync(task),
    }),
  });
  const a = store.plan!.workouts[0];
  await act(async () => {
    await store.startSession({ workoutId: a.id });
  });
  armed = true;
  await act(async () => {
    await expect(store.finishSession({ notes: 'x', updateWorkout: true })).rejects.toThrow('disk I/O error');
  });
  armed = false;
  expect(await getLiveSession(db)).not.toBeNull();
  expect(store.live).not.toBeNull();
  expect(store.sessions).toHaveLength(0);
});

test('today’s workout: the next one, or the one already finished today', async () => {
  await setup();
  const [a, b] = store.plan!.workouts;
  expect(store.today).toMatchObject({ workoutId: a.id, done: false });
  await act(async () => {
    await store.startSession({ workoutId: a.id });
  });
  await act(() => store.finishSession({ notes: '', updateWorkout: false }));
  expect(store.schedule.next!.id).toBe(b.id);
  expect(store.today).toMatchObject({ workoutId: a.id, done: true });
});
