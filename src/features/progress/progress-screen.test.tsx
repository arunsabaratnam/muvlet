import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { router } from 'expo-router';

import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { saveAnswers } from '@/features/onboarding/saved-answers';
import { startPlan } from '@/features/workouts/data/plan-repo';
import { finishSession, startLiveSession } from '@/features/workouts/data/session-repo';
import { useWorkouts, WorkoutsProvider, type WorkoutsStore } from '@/features/workouts/data/store';
import { emptySession } from '@/features/workouts/logger/model';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { prepareDb } from '@/lib/db/prepare';
import { serialized } from '@/lib/db/serial';
import { createTestDb } from '@/lib/db/test-db';

import ProgressScreen from './progress-screen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 6, 18, 30));
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

test('shows the level, the bar and your XP', async () => {
  await render(<ProgressScreen />);

  expect(screen.getByText('Gym Rookie')).toBeOnTheScreen();
  expect(screen.getByText('2,080')).toBeOnTheScreen();
  expect(screen.getByText('XP')).toBeOnTheScreen();
  expect(screen.getByText('of 2,200')).toBeOnTheScreen();
  expect(screen.getByLabelText('A barbell with 3 plates a side')).toBeOnTheScreen();
});

test('shows 16 weeks coloured by what you trained, with a key and no counts', async () => {
  await render(<ProgressScreen />);

  expect(screen.getByText('Last 16 weeks')).toBeOnTheScreen();
  expect(
    screen.getByLabelText(/^Last 16 weeks: \d+ push, \d+ pull, \d+ legs, \d+ upper body, \d+ full body and \d+ stretch/),
  ).toBeOnTheScreen();
  for (const name of ['Push', 'Pull', 'Legs', 'Stretch']) {
    expect(screen.getByText(name)).toBeOnTheScreen();
  }
  expect(screen.queryByText(/weeks in a row/)).not.toBeOnTheScreen();
});

test('lists your newest PRs plainly and opens your workouts', async () => {
  await render(<ProgressScreen />);

  expect(screen.getByText('Goblet squat')).toBeOnTheScreen();
  expect(screen.getByText('30 lb × 12')).toBeOnTheScreen();
  expect(screen.queryByText('+2 reps')).not.toBeOnTheScreen();

  await fireEvent.press(screen.getByLabelText('PRs. Open all your workouts and PRs'));
  expect(router.push).toHaveBeenCalledWith('/progress/history');
});

test('shows the newest badges and the next one, and opens them all', async () => {
  await render(<ProgressScreen />);

  expect(screen.getByText('6 of 18')).toBeOnTheScreen();
  for (const name of ['4 weeks running', 'Perfect week', '25 workouts']) {
    expect(screen.getByText(name)).toBeOnTheScreen();
  }
  expect(screen.queryByText('First comeback')).not.toBeOnTheScreen();

  await fireEvent.press(screen.getByLabelText('Badges, 6 of 18. Open all badges'));
  expect(router.push).toHaveBeenCalledWith('/progress/badges');
});

describe('from the workouts done', () => {
  test('left open past midnight, today moves on and the new day counts', async () => {
    jest.setSystemTime(new Date(2026, 11, 7, 23, 58));
    const db = serialized(await createTestDb());
    await prepareDb(db);
    await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30 });
    await setJson(db, FINISHED_KEY, true);
    await startPlan(db, { programId: 'full-body-starter', name: 'Full Body Starter', contentVersion: 1, reasons: [], workouts: [{ name: 'A', short: 'A', exercises: [] }] });
    let store: WorkoutsStore | undefined;
    function Probe() {
      const workouts = useWorkouts();
      useEffect(() => {
        store = workouts;
      });
      return null;
    }
    await render(
      <DbContext value={db}>
        <OnboardingFinishedProvider>
          <NutritionSettingsProvider>
            <WorkoutsProvider>
              <ProgressScreen />
              <Probe />
            </WorkoutsProvider>
          </NutritionSettingsProvider>
        </OnboardingFinishedProvider>
      </DbContext>,
    );
    await screen.findByText('50');
    await act(async () => {
      jest.setSystemTime(new Date(2026, 11, 8, 9));
      jest.advanceTimersByTime(12 * 60 * 60 * 1000);
    });
    await act(async () => {
      await store!.startSession('empty');
    });
    await act(() => store!.finishSession({ notes: '', updateWorkout: false }));
    expect(screen.getByLabelText(/^Last 16 weeks: .* 1 full body /)).toBeOnTheScreen();
  });

  test('the real level and no sample PRs', async () => {
    const db = serialized(await createTestDb());
    await prepareDb(db);
    await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30 });
    await setJson(db, FINISHED_KEY, true);
    await startPlan(db, { programId: 'full-body-starter', name: 'Full Body Starter', contentVersion: 1, reasons: [], workouts: [{ name: 'A', short: 'A', exercises: [] }] });
    for (const day of [1, 3, 5]) {
      const session = { ...emptySession(new Date(2026, 11, day, 18)), name: 'Full body A' };
      await startLiveSession(db, session);
      await finishSession(db, session.id, '', new Date(2026, 11, day, 18, 45).toISOString());
    }
    await render(
      <DbContext value={db}>
        <OnboardingFinishedProvider>
          <NutritionSettingsProvider>
            <WorkoutsProvider>
              <ProgressScreen />
            </WorkoutsProvider>
          </NutritionSettingsProvider>
        </OnboardingFinishedProvider>
      </DbContext>,
    );
    expect(await screen.findByText('650')).toBeOnTheScreen();
    expect(screen.queryByText('2,080')).toBeNull();
    expect(screen.queryByText(/Bench/)).toBeNull();
    expect(screen.queryByText('35 lb × 8')).toBeNull();
  });
});
