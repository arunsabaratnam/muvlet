import { act, fireEvent, render, screen } from '@testing-library/react-native';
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

import { getLiveSession, startLiveSession } from '../data/session-repo';
import { WorkoutsProvider } from '../data/store';
import { LoggerScreen } from './logger-screen';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({})),
}));
// The swipe itself is a native gesture; here a row's Delete is simply shown beside it.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children, renderRightActions }: { children: React.ReactNode; renderRightActions?: () => React.ReactNode }) => (
    <>
      {children}
      {renderRightActions?.()}
    </>
  ),
}));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

async function seeded() {
  const db = serialized(await createTestDb());
  await prepareDb(db);
  await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30, weightUnits: 'lb' });
  await setJson(db, FINISHED_KEY, true);
  await startLiveSession(db, {
    id: 'live',
    name: 'Full body B',
    userWorkoutId: null,
    userProgramId: null,
    programId: null,
    startedAt: new Date().toISOString(),
    notes: '',
    exercises: [
      {
        exerciseId: 'leg-press',
        restSeconds: 120,
        repsMin: 10,
        repsMax: 12,
        sets: ['a', 'b', 'c'].map((id) => ({ id, kind: 'normal' as const, weightKg: null, enteredUnit: null, reps: null, durationSeconds: null, doneAt: null })),
      },
    ],
  });
  return db;
}

async function open(db: Db) {
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            <LoggerScreen />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  await screen.findByText('Full body B');
}

async function tickFirstSet() {
  await fireEvent.changeText(screen.getByLabelText('Set 1 weight in pounds'), '130');
  await fireEvent.changeText(screen.getByLabelText('Set 1 reps'), '12');
  await fireEvent.press(screen.getByLabelText('Mark set 1 done'));
}

beforeEach(() => jest.clearAllMocks());

test('ticking a set saves it, adds its volume and starts the rest', async () => {
  await open(await seeded());
  expect(screen.getByText('Leg press')).toBeOnTheScreen();
  await tickFirstSet();
  expect(await screen.findByLabelText('Set 1 done')).toBeOnTheScreen();
  expect(screen.getByText('1,560 lb')).toBeOnTheScreen();
  expect(screen.getByText('1 of 3')).toBeOnTheScreen();
  expect(await screen.findByRole('timer')).toHaveTextContent('2:00');
  expect(screen.getByText('Rest · next: set 2, 130 lb')).toBeOnTheScreen();
});

test('Skip hides the rest', async () => {
  await open(await seeded());
  await tickFirstSet();
  await screen.findByRole('timer');
  await fireEvent.press(screen.getByText('Skip'));
  expect(screen.queryByRole('timer')).toBeNull();
});

test('a ticked set is still done after the screen reopens', async () => {
  const db = await seeded();
  await open(db);
  await tickFirstSet();
  await screen.findByLabelText('Set 1 done');
  screen.unmount();
  const live = await getLiveSession(db);
  expect(live!.exercises[0].sets[0]).toMatchObject({ reps: 12, enteredUnit: 'lb' });
  await open(db);
  expect(screen.getByLabelText('Set 1 done')).toBeOnTheScreen();
});

test('typing saves after a pause, without a tick', async () => {
  jest.useFakeTimers();
  const db = await seeded();
  await open(db);
  await fireEvent.changeText(screen.getByLabelText('Set 2 reps'), '9');
  await act(async () => {
    jest.advanceTimersByTime(350);
  });
  jest.useRealTimers();
  await act(async () => {});
  expect((await getLiveSession(db))!.exercises[0].sets[1].reps).toBe(9);
});

test('Cancel workout asks, then throws the workout away', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent.press(screen.getByText('Cancel workout'));
  await fireEvent.press(await screen.findByText('Discard workout'));
  expect(await getLiveSession(db)).toBeNull();
});

test('swiping a set offers Delete, which removes it', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent.press(screen.getByLabelText('Delete set 3'));
  expect(screen.queryByLabelText('Set 3 reps')).toBeNull();
  await act(async () => {});
  expect((await getLiveSession(db))!.exercises[0].sets).toHaveLength(2);
});

test('a weight set ticked with nothing to go on asks for the weight', async () => {
  await open(await seeded());
  await fireEvent.press(screen.getByLabelText('Mark set 1 done'));
  expect(screen.getByLabelText('Mark set 1 done')).toBeOnTheScreen();
  expect(screen.getByLabelText('Set 1 weight in pounds')).toHaveProp('autoFocus', true);
});

test('ticking keeps the same row, so a screen reader stays on it', async () => {
  await open(await seeded());
  const button = screen.getByLabelText('Mark set 1 done');
  await fireEvent.changeText(screen.getByLabelText('Set 1 weight in pounds'), '100');
  await fireEvent.press(button);
  expect(button).toBeOnTheScreen();
  expect(button).toHaveAccessibleName('Set 1 done');
  // Unticked, it reads back what was saved.
  await fireEvent.press(button);
  expect(screen.getByLabelText('Set 1 weight in pounds')).toHaveDisplayValue('100');
});

test('a screen reader can delete a set without a swipe', async () => {
  const db = await seeded();
  await open(db);
  await fireEvent(screen.getByLabelText('Mark set 2 done'), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
  await act(async () => {});
  expect((await getLiveSession(db))!.exercises[0].sets).toHaveLength(2);
});
