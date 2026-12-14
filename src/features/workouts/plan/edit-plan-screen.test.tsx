import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';

import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { loadAnswers, saveAnswers } from '@/features/onboarding/saved-answers';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { prepareDb } from '@/lib/db/prepare';
import { serialized } from '@/lib/db/serial';
import { createTestDb } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { getActivePlan, startPlan } from '../data/plan-repo';
import { WorkoutsProvider } from '../data/store';
import { EditPlanScreen } from './edit-plan-screen';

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
    { name: 'Full body A', short: 'A', exercises: [ex('dumbbell-box-squat'), ex('dumbbell-bench-press')] },
    { name: 'Full body B', short: 'B', exercises: [ex('leg-press')] },
  ],
};

/** Days Sunday-first, as onboarding saves them. */
async function seeded(days = [1, 3, 5]) {
  const db = serialized(await createTestDb());
  await prepareDb(db);
  await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', goal: 'Get stronger', aboutDone: true, age: 30, days });
  await setJson(db, FINISHED_KEY, true);
  await startPlan(db, PLAN);
  return db;
}

async function open(db: Db) {
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            <EditPlanScreen />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  await screen.findByText('Edit plan');
}

beforeEach(() => jest.clearAllMocks());

test('the plan’s name, days and workouts, in order', async () => {
  await open(await seeded());
  expect(screen.getByDisplayValue('Full Body Starter')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Monday' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Tuesday' })).not.toBeSelected();
  expect(screen.getByText('2 exercises')).toBeOnTheScreen();
  expect(screen.getByText('1 exercise')).toBeOnTheScreen();
});

test('turning on Tuesday saves it with the other days, keeping the other answers', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent.press(screen.getByRole('button', { name: 'Tuesday' }));
  expect(await loadAnswers(db)).toMatchObject({ days: [1, 2, 3, 5], goal: 'Get stronger' });
  expect(screen.getByRole('button', { name: 'Tuesday' })).toBeSelected();
});

test('fewer than 2 days is refused', async () => {
  const db = await seeded([1, 3]);
  await open(db);
  await fireEvent.press(screen.getByRole('button', { name: 'Monday' }));
  expect(screen.getByText('Pick 2 to 5 days')).toBeOnTheScreen();
  expect((await loadAnswers(db))!.days).toEqual([1, 3]);
});

test('more than 5 days is refused', async () => {
  const db = await seeded([1, 2, 3, 4, 5]);
  await open(db);
  await fireEvent.press(screen.getByRole('button', { name: 'Saturday' }));
  expect(screen.getByText('Pick 2 to 5 days')).toBeOnTheScreen();
  expect((await loadAnswers(db))!.days).toEqual([1, 2, 3, 4, 5]);
});

test('Move up on B puts it first', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent(screen.getByLabelText('Full body B, 1 exercise'), 'accessibilityAction', { nativeEvent: { actionName: 'moveUp' } });
  expect((await getActivePlan(db))!.workouts.map((w) => w.name)).toEqual(['Full body B', 'Full body A']);
});

test('a new name saves on Done', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'My plan');
  expect((await getActivePlan(db))!.name).toBe('Full Body Starter');
  await fireEvent.press(screen.getByText('Done'));
  expect((await getActivePlan(db))!.name).toBe('My plan');
  expect(router.back).toHaveBeenCalled();
});

test('a workout row opens it to edit; Add a workout adds one and opens it', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent.press(screen.getByLabelText('Full body A, 2 exercises'));
  const a = (await getActivePlan(db))!.workouts[0];
  expect(router.push).toHaveBeenCalledWith(`/workouts/edit/${a.id}`);
  await fireEvent.press(screen.getByText('Add a workout'));
  const added = (await getActivePlan(db))!.workouts[2];
  expect(added.name).toBe('Workout C');
  expect(router.push).toHaveBeenLastCalledWith(`/workouts/edit/${added.id}`);
});

test('Reset asks before changing anything', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent(screen.getByLabelText('Full body B, 1 exercise'), 'accessibilityAction', { nativeEvent: { actionName: 'moveUp' } });
  await fireEvent.press(screen.getByText('Reset to the original plan'));
  expect(await screen.findByText('Reset your plan?')).toBeOnTheScreen();
  expect((await getActivePlan(db))!.workouts[0].name).toBe('Full body B');
  await fireEvent.press(screen.getByText('Reset plan'));
  const names = (await getActivePlan(db))!.workouts.map((w) => w.name);
  expect(names[0]).toBe('Full body A');
});

test('Switch to another plan opens all plans', async () => {
  await open(await seeded());
  await fireEvent.press(screen.getByText('Switch to another plan'));
  expect(router.push).toHaveBeenCalledWith('/workouts/plans');
});

test('a typed name saves even when leaving by a swipe', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Swiped plan');
  screen.unmount();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect((await getActivePlan(db))!.name).toBe('Swiped plan');
});

test('after Reset, Done keeps the rebuilt plan’s name', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'My plan');
  await fireEvent.press(screen.getByText('Done'));
  await fireEvent.press(screen.getByText('Reset to the original plan'));
  await fireEvent.press(await screen.findByText('Reset plan'));
  expect(screen.getByLabelText('Name')).toHaveDisplayValue('Full Body Starter');
  await fireEvent.press(screen.getByText('Done'));
  expect((await getActivePlan(db))!.name).toBe('Full Body Starter');
});
