import { fireEvent, render, screen } from '@testing-library/react-native';
import 'react-native-gesture-handler/jestSetup';

import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { DEFAULT_ANSWERS, KG_PER_LB } from '@/features/onboarding/answers';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { saveAnswers } from '@/features/onboarding/saved-answers';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { prepareDb } from '@/lib/db/prepare';
import { serialized } from '@/lib/db/serial';
import { createTestDb } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { getActivePlan, startPlan } from '../data/plan-repo';
import { finishSession, getLiveSession, listFinished, startLiveSession } from '../data/session-repo';
import { WorkoutsProvider } from '../data/store';
import type { LiveSession } from '../data/types';
import { fromWorkout } from './model';
import { SaveScreen } from './save-screen';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
const mockClose = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useNavigation: () => ({ getParent: () => ({ goBack: mockClose }) }),
}));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

const lb = (pounds: number) => pounds * KG_PER_LB;
const now = new Date();
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();
const plan = {
  programId: 'full-body-starter',
  name: 'Full Body Starter',
  contentVersion: 1,
  reasons: [],
  workouts: [
    { name: 'Full body A', short: 'A', exercises: [{ exerciseId: 'leg-press', sets: 2, repsMin: 10, repsMax: 12, restSeconds: 120 }] },
    { name: 'Full body B', short: 'B', exercises: [{ exerciseId: 'lat-pulldown', sets: 2, repsMin: 10, repsMax: 12, restSeconds: 120 }] },
  ],
};

/** Every set done at `pounds` × `reps`. */
function done(live: LiveSession, pounds: number, reps: number): LiveSession {
  return {
    ...live,
    exercises: live.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((s) => ({ ...s, weightKg: lb(pounds), enteredUnit: 'lb' as const, reps, doneAt: minutesAgo(5) })),
    })),
  };
}

async function seeded(change: (live: LiveSession) => LiveSession = (l) => l) {
  const db = serialized(await createTestDb());
  await prepareDb(db);
  await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30, weightUnits: 'lb' });
  await setJson(db, FINISHED_KEY, true);
  await startPlan(db, plan);
  const a = (await getActivePlan(db))!.workouts[0];
  const origin = { userWorkoutId: a.id, userProgramId: (await getActivePlan(db))!.id, programId: 'full-body-starter' };
  // Last week's Full body A: leg press 130 × 12.
  const before = fromWorkout({ name: a.name, exercises: plan.workouts[0].exercises }, origin, { now: new Date(minutesAgo(60 * 24 * 7)), firstSession: false, maxSets: 2 });
  await startLiveSession(db, done(before, 130, 12));
  await finishSession(db, before.id, '', minutesAgo(60 * 24 * 7 - 45));
  const live = fromWorkout({ name: a.name, exercises: plan.workouts[0].exercises }, origin, { now: new Date(minutesAgo(46)), firstSession: false, maxSets: 2 });
  await startLiveSession(db, change(live));
  return { db, workoutId: a.id };
}

async function open(db: Db) {
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            <SaveScreen />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  await screen.findByText('Full body A');
}

beforeEach(() => jest.clearAllMocks());

test('the totals, and a heavier leg press than last time as a new best', async () => {
  const { db } = await seeded((live) => done(live, 140, 12));
  await open(db);
  expect(screen.getByText('46 min')).toBeOnTheScreen();
  expect(screen.getByText('3,360 lb')).toBeOnTheScreen();
  expect(screen.getByText('2')).toBeOnTheScreen();
  expect(screen.getByText('New bests')).toBeOnTheScreen();
  expect(screen.getByText('140 lb × 12')).toBeOnTheScreen();
});

test('no bests and no Update row when nothing is new or different', async () => {
  const { db } = await seeded((live) => done(live, 120, 10));
  await open(db);
  expect(screen.queryByText('New bests')).toBeNull();
  expect(screen.queryByText(/^Update /)).toBeNull();
});

test('Save with Update on writes the extra set to the workout and keeps the notes', async () => {
  const { db, workoutId } = await seeded((live) => {
    const ex = live.exercises[0];
    return done({ ...live, exercises: [{ ...ex, sets: [...ex.sets, { ...ex.sets[0], id: 'extra' }] }] }, 120, 10);
  });
  await open(db);
  expect(screen.getByText('Update Full body A')).toBeOnTheScreen();
  expect(screen.getByText('Set added to Leg press')).toBeOnTheScreen();
  expect(screen.getByRole('switch', { name: 'Update Full body A' })).toBeChecked();
  await fireEvent.changeText(screen.getByPlaceholderText('How did it go?'), 'Strong today');
  await fireEvent.press(screen.getByText('Save workout'));
  const row = await db.getFirstAsync<{ sets: number }>('SELECT sets FROM user_workout_exercise WHERE workout_id = ?', workoutId);
  expect(row!.sets).toBe(3);
  const [latest] = await listFinished(db);
  expect(latest).toMatchObject({ notes: 'Strong today', name: 'Full body A' });
  expect(await getLiveSession(db)).toBeNull();
  expect(mockClose).toHaveBeenCalled();
});

test('Update off leaves the workout as it was', async () => {
  const { db, workoutId } = await seeded((live) => {
    const ex = live.exercises[0];
    return done({ ...live, exercises: [{ ...ex, sets: [...ex.sets, { ...ex.sets[0], id: 'extra' }] }] }, 120, 10);
  });
  await open(db);
  await fireEvent.press(screen.getByRole('switch', { name: 'Update Full body A' }));
  await fireEvent.press(screen.getByText('Save workout'));
  const row = await db.getFirstAsync<{ sets: number }>('SELECT sets FROM user_workout_exercise WHERE workout_id = ?', workoutId);
  expect(row!.sets).toBe(2);
});

test('Discard asks first, then leaves nothing behind', async () => {
  const { db } = await seeded();
  await open(db);
  await fireEvent.press(screen.getByText('Discard workout'));
  expect(await getLiveSession(db)).not.toBeNull();
  await fireEvent.press(await screen.findByText('Discard'));
  expect(await getLiveSession(db)).toBeNull();
  expect(await listFinished(db)).toHaveLength(1);
  expect(mockClose).toHaveBeenCalled();
});

test('an empty workout can be named and saved as a workout in the plan', async () => {
  const db = serialized(await createTestDb());
  await prepareDb(db);
  await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30 });
  await setJson(db, FINISHED_KEY, true);
  await startPlan(db, plan);
  const empty = fromWorkout({ name: 'Workout', exercises: plan.workouts[1].exercises }, { userWorkoutId: null, userProgramId: null, programId: null }, {
    now: new Date(minutesAgo(30)),
    firstSession: false,
    maxSets: 2,
  });
  await startLiveSession(db, done(empty, 100, 10));
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            <SaveScreen />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  const name = await screen.findByLabelText('Workout name');
  await fireEvent.changeText(name, 'Back day');
  await fireEvent.press(screen.getByRole('switch', { name: 'Save as a workout' }));
  await fireEvent.press(screen.getByText('Save workout'));
  const workouts = (await getActivePlan(db))!.workouts;
  expect(workouts.at(-1)).toMatchObject({ name: 'Back day', exercises: [expect.objectContaining({ exerciseId: 'lat-pulldown', sets: 2 })] });
  expect((await listFinished(db))[0].name).toBe('Back day');
});
