import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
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

import { content } from '../content';
import { getActivePlan, startPlan } from '../data/plan-repo';
import { useWorkouts, WorkoutsProvider, type WorkoutsStore } from '../data/store';
import { ExerciseScreen } from './exercise-screen';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

const PLAN = {
  programId: 'full-body-starter',
  name: 'Full Body Starter',
  contentVersion: 1,
  reasons: [],
  workouts: [
    {
      name: 'Full body A',
      short: 'A',
      exercises: [
        { exerciseId: 'dumbbell-box-squat', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 120 },
        { exerciseId: 'dumbbell-bench-press', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 },
      ],
    },
  ],
};

let store: WorkoutsStore;
function Probe() {
  const workouts = useWorkouts();
  useEffect(() => {
    store = workouts;
  });
  return null;
}

async function open(page: ReactNode, ready: string) {
  const db: Db = serialized(await createTestDb());
  await prepareDb(db);
  await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', experience: 'Tried it a few times', aboutDone: true, age: 30 });
  await setJson(db, FINISHED_KEY, true);
  await startPlan(db, PLAN);
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            {page}
            <Probe />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  await screen.findByRole('header', { name: ready });
  return db;
}

beforeEach(() => jest.clearAllMocks());

test('the page: chips, how to do it in numbered steps, what to feel, and the credit', async () => {
  await open(<ExerciseScreen exerciseId="dumbbell-bench-press" />, 'Dumbbell bench press');
  const bench = content.exercise('dumbbell-bench-press')!;
  expect(screen.getByText('Chest')).toBeOnTheScreen();
  expect(screen.getByText('Dumbbells and a bench')).toBeOnTheScreen();
  expect(screen.getByText('How to do it')).toBeOnTheScreen();
  bench.steps.forEach((step, i) => {
    expect(screen.getByText(step)).toBeOnTheScreen();
    expect(screen.getByText(String(i + 1))).toBeOnTheScreen();
  });
  expect(screen.getByText(bench.feel)).toBeOnTheScreen();
  expect(screen.getByText('Adapted from Everkinetic (Greg Priday), CC BY-SA 4.0')).toBeOnTheScreen();
  expect(screen.getByText('Full body A · 3 × 8–12 · rest 1:30')).toBeOnTheScreen();
});

test('a level-1 move says so', async () => {
  await open(<ExerciseScreen exerciseId="leg-press" />, 'Leg press');
  expect(screen.getByText('Good first move')).toBeOnTheScreen();
  expect(screen.queryByText('In your plan')).toBeNull();
});

test('the Form check card shows only where Form check has the move', async () => {
  await open(<ExerciseScreen exerciseId="bicep-curl" />, 'Bicep curl');
  await fireEvent.press(screen.getByRole('button', { name: /Axel can talk you through it/ }));
  expect(router.push).toHaveBeenCalledWith('/form-check/bicep-curl', { withAnchor: true });
  screen.unmount();
  await open(<ExerciseScreen exerciseId="leg-press" />, 'Leg press');
  expect(screen.queryByText('Axel can talk you through it')).toBeNull();
});

test('swapping Dumbbell box squat for Leg press changes the plan and keeps its targets', async () => {
  const db = await open(<ExerciseScreen exerciseId="dumbbell-box-squat" />, 'Dumbbell box squat');
  await fireEvent.press(screen.getByRole('button', { name: 'Swap Dumbbell box squat' }));
  expect(await screen.findByText('Best swaps for you')).toBeOnTheScreen();
  expect(screen.getByText('Also works your legs')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Swap in Leg press' }));
  const a = (await getActivePlan(db))!.workouts[0];
  expect(a.exercises[0]).toMatchObject({ exerciseId: 'leg-press', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 120 });
  expect(router.replace).toHaveBeenCalledWith('/workouts/exercise/leg-press');
});

test('"Pick any exercise" swaps in what the library picks', async () => {
  const db = await open(<ExerciseScreen exerciseId="dumbbell-box-squat" />, 'Dumbbell box squat');
  await fireEvent.press(screen.getByRole('button', { name: 'Swap Dumbbell box squat' }));
  await fireEvent.press(await screen.findByText('Pick any exercise'));
  expect(router.push).toHaveBeenCalledWith('/workouts/exercises?pick=1');
  await act(() => store.pick.finish(['dumbbell-squat']));
  await act(async () => {});
  expect((await getActivePlan(db))!.workouts[0].exercises[0].exerciseId).toBe('dumbbell-squat');
  // Then the page is the new exercise's, as a swap from the sheet leaves it.
  expect(router.replace).toHaveBeenCalledWith('/workouts/exercise/dumbbell-squat');
});

test('the swap sheet scrolls, so every option and "Pick any exercise" can be reached', async () => {
  await open(<ExerciseScreen exerciseId="dumbbell-box-squat" />, 'Dumbbell box squat');
  await fireEvent.press(screen.getByRole('button', { name: 'Swap Dumbbell box squat' }));
  const list = await screen.findByTestId('swap-options');
  expect(list.type).toBe('RCTScrollView');
  expect(within(list).getByText('Pick any exercise')).toBeOnTheScreen();
});

test('from the workout in progress, the page has no plan swap', async () => {
  await open(<ExerciseScreen exerciseId="dumbbell-box-squat" inWorkout />, 'Dumbbell box squat');
  expect(screen.queryByRole('button', { name: 'Swap Dumbbell box squat' })).toBeNull();
});
