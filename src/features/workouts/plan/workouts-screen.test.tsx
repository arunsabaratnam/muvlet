import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';

import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { saveAnswers } from '@/features/onboarding/saved-answers';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { prepareDb } from '@/lib/db/prepare';
import { serialized } from '@/lib/db/serial';
import { createTestDb } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { getActivePlan, startPlan } from '../data/plan-repo';
import { finishSession, getLiveSession, startLiveSession } from '../data/session-repo';
import { WorkoutsProvider } from '../data/store';
import { emptySession } from '../logger/model';
import { WorkoutsScreen } from './workouts-screen';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

const ex = (exerciseId: string) => ({ exerciseId, sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 });
const PLAN = {
  programId: 'full-body-starter',
  name: 'Full Body Starter',
  contentVersion: 1,
  reasons: [],
  workouts: [
    { name: 'Full body A', short: 'A', exercises: [ex('dumbbell-box-squat'), ex('dumbbell-bench-press'), ex('seated-cable-row')] },
    { name: 'Full body B', short: 'B', exercises: [ex('leg-press'), ex('close-grip-pulldown'), ex('incline-dumbbell-press'), ex('glute-bridge')] },
  ],
};

async function seeded({ plan = true, doneA = true } = {}) {
  const db = serialized(await createTestDb());
  await prepareDb(db);
  if (plan) {
    await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30, days: [1, 3, 5] });
    await setJson(db, FINISHED_KEY, true);
    await startPlan(db, PLAN);
  }
  if (doneA && plan) {
    const active = (await getActivePlan(db))!;
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const session = { ...emptySession(yesterday), name: 'Full body A', userWorkoutId: active.workouts[0].id, userProgramId: active.id };
    await startLiveSession(db, session);
    await finishSession(db, session.id, '', new Date(yesterday.getTime() + 45 * 60_000).toISOString());
  }
  return db;
}

async function open(db: Db) {
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            <WorkoutsScreen />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  await screen.findByText('Workouts');
}

beforeEach(() => jest.clearAllMocks());

test('next up is the workout after the last one done, and A shows when it was done', async () => {
  await open(await seeded());
  expect(screen.getByText('Next up')).toBeOnTheScreen();
  expect(screen.getAllByText('Full body B').length).toBeGreaterThan(0);
  expect(screen.getByText('4 exercises · about 35 min')).toBeOnTheScreen();
  expect(screen.getByText('Full Body Starter')).toBeOnTheScreen();
  expect(screen.getByText('3 days a week')).toBeOnTheScreen();
  expect(screen.getByText('Dumbbell box squat, Dumbbell bench press, Seated cable row')).toBeOnTheScreen();
  const yesterday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.now() - 864e5).getDay()];
  expect(screen.getByText(`Last done ${yesterday}`)).toBeOnTheScreen();
  expect(screen.getByText('Not done yet')).toBeOnTheScreen();
});

test('Start workout opens the logger with the next workout’s exercises', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent.press(screen.getByText('Start workout'));
  expect(router.push).toHaveBeenCalledWith('/workout');
  const live = await getLiveSession(db);
  expect(live!.name).toBe('Full body B');
  expect(live!.exercises.map((e) => e.exerciseId)).toEqual(['leg-press', 'close-grip-pulldown', 'incline-dumbbell-press', 'glute-bridge']);
});

test('a workout’s own Start starts that one', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent.press(screen.getByRole('button', { name: 'Start Full body A' }));
  expect((await getLiveSession(db))!.name).toBe('Full body A');
});

test('+ Empty workout starts one with nothing in it', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent.press(screen.getByText('+ Empty workout'));
  expect((await getLiveSession(db))!.exercises).toEqual([]);
  expect(router.push).toHaveBeenCalledWith('/workout');
});

test('with no plan, the card offers to pick one', async () => {
  await open(await seeded({ plan: false }));
  await fireEvent.press(await screen.findByText('Pick a plan'));
  expect(router.push).toHaveBeenCalledWith('/workouts/plans');
  expect(screen.queryByText('Next up')).toBeNull();
});

test('a workout can be renamed, duplicated and deleted from its menu', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent.press(screen.getByLabelText('Full body A options'));
  await fireEvent.press(await screen.findByText('Duplicate'));
  expect((await getActivePlan(db))!.workouts.map((w) => w.name)).toEqual(['Full body A', 'Full body B', 'Full body A copy']);
  await fireEvent.press(screen.getByLabelText('Full body A copy options'));
  await fireEvent.press(await screen.findByText('Rename'));
  await fireEvent.changeText(await screen.findByLabelText('Workout name'), 'Arms');
  await fireEvent.press(screen.getByText('Save'));
  expect((await getActivePlan(db))!.workouts.at(-1)!.name).toBe('Arms');
  await fireEvent.press(screen.getByLabelText('Arms options'));
  await fireEvent.press(await screen.findByText('Delete'));
  await fireEvent.press(await screen.findByText('Delete workout'));
  expect((await getActivePlan(db))!.workouts.map((w) => w.name)).toEqual(['Full body A', 'Full body B']);
});

test('the rows open all plans and the exercises', async () => {
  await open(await seeded());
  await fireEvent.press(screen.getByText('All plans'));
  expect(router.push).toHaveBeenCalledWith('/workouts/plans');
  await fireEvent.press(screen.getByText('Exercises'));
  expect(router.push).toHaveBeenCalledWith('/workouts/exercises');
});

test('before a first workout, the next one shows its capped time, as Today does', async () => {
  await open(await seeded({ doneA: false }));
  // Full body A: 3 exercises capped at 2 sets each: 6 × 2.5 + 5 = 20 min.
  expect(screen.getByText('3 exercises · about 20 min')).toBeOnTheScreen();
});
