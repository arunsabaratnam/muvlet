import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import 'react-native-gesture-handler/jestSetup';

import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { DEFAULT_ANSWERS, type Answers } from '@/features/onboarding/answers';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { saveAnswers } from '@/features/onboarding/saved-answers';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { prepareDb } from '@/lib/db/prepare';
import { serialized } from '@/lib/db/serial';
import { createTestDb } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { getLiveSession, startLiveSession } from '../data/session-repo';
import { useWorkouts, WorkoutsProvider, type WorkoutsStore } from '../data/store';
import { emptySession } from '../logger/model';
import { LibraryScreen } from './library-screen';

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

let store: WorkoutsStore;
function Probe() {
  const workouts = useWorkouts();
  useEffect(() => {
    store = workouts;
  });
  return null;
}

async function open(screenUnderTest: ReactNode, { answers = {}, live = false }: { answers?: Partial<Answers>; live?: boolean } = {}) {
  const db: Db = serialized(await createTestDb());
  await prepareDb(db);
  await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', experience: 'Tried it a few times', aboutDone: true, age: 30, ...answers });
  await setJson(db, FINISHED_KEY, true);
  if (live) await startLiveSession(db, emptySession(new Date()));
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            {screenUnderTest}
            <Probe />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  await screen.findByText('Exercises');
  return db;
}

beforeEach(() => jest.clearAllMocks());

test('sections by area, each row with its kit, and plan exercises marked', async () => {
  await open(<LibraryScreen />);
  expect(screen.getByRole('header', { name: 'Legs' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Chest' })).toBeOnTheScreen();
  expect(screen.getAllByText('In your plan').length).toBeGreaterThan(0);
  expect(screen.getByRole('button', { name: /^Dumbbell bench press, Dumbbells, bench/ })).toBeOnTheScreen();
});

test('"db press" finds Dumbbell bench press by its alias', async () => {
  await open(<LibraryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Search exercises'), 'db press');
  expect(screen.getByText('Dumbbell bench press')).toBeOnTheScreen();
  expect(screen.queryByText('Leg press')).toBeNull();
});

test('Legs hides the bench press', async () => {
  await open(<LibraryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Legs' }));
  expect(screen.getByRole('button', { name: 'Legs' })).toBeSelected();
  expect(screen.queryByText('Dumbbell bench press')).toBeNull();
  expect(screen.getByText('Leg press')).toBeOnTheScreen();
});

test('a knees limit marks Dumbbell lunge "Go easy: knees"', async () => {
  await open(<LibraryScreen />, { answers: { limits: ['Knees'] } });
  await fireEvent.changeText(screen.getByLabelText('Search exercises'), 'dumbbell lunge');
  expect(screen.getByRole('button', { name: 'Dumbbell lunge, Dumbbells, Go easy: knees' })).toBeOnTheScreen();
});

test('a row opens the exercise', async () => {
  await open(<LibraryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: /^Leg press,/ }));
  expect(router.push).toHaveBeenCalledWith('/workouts/exercise/leg-press');
});

test('pick mode: two picked, "Add 2 exercises" adds both to the workout', async () => {
  const db = await open(<LibraryScreen pick />, { live: true });
  await act(async () => store.pick.begin({ kind: 'live' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: /^Leg press,/ }));
  await fireEvent.press(screen.getByRole('checkbox', { name: /^Lateral raise,/ }));
  expect(screen.getByRole('checkbox', { name: /^Leg press,/ })).toBeChecked();
  await fireEvent.press(screen.getByText('Add 2 exercises'));
  expect((await getLiveSession(db))!.exercises.map((e) => e.exerciseId)).toEqual(['leg-press', 'lateral-raise']);
  expect(router.back).toHaveBeenCalled();
});

test('a swap picks one', async () => {
  await open(<LibraryScreen pick />, { live: true });
  await act(async () => {
    await store.updateLive((was) => ({ ...was, exercises: [{ exerciseId: 'leg-press', restSeconds: 90, repsMin: 8, repsMax: 12, sets: [] }] }));
    store.pick.begin({ kind: 'swap-live', exIndex: 0 });
  });
  await fireEvent.press(screen.getByRole('checkbox', { name: /^Dumbbell squat,/ }));
  await fireEvent.press(screen.getByRole('checkbox', { name: /^Goblet|^Dumbbell box squat,/ }));
  expect(screen.getByRole('checkbox', { name: /^Dumbbell squat,/ })).not.toBeChecked();
  expect(screen.getByText('Swap')).toBeOnTheScreen();
});

test('a double tap on "Add 2 exercises" adds them once and goes back once', async () => {
  const db = await open(<LibraryScreen pick />, { live: true });
  await act(async () => store.pick.begin({ kind: 'live' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: /^Leg press,/ }));
  await fireEvent.press(screen.getByRole('checkbox', { name: /^Lateral raise,/ }));
  const add = screen.getByRole('button', { name: 'Add 2 exercises' });
  // Two taps before the screen redraws.
  await act(async () => {
    fireEvent.press(add);
    fireEvent.press(add);
  });
  await act(async () => {});
  expect((await getLiveSession(db))!.exercises.map((e) => e.exerciseId)).toEqual(['leg-press', 'lateral-raise']);
  expect(router.back).toHaveBeenCalledTimes(1);
});
