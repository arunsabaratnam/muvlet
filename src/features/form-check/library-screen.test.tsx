import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { colors, workoutChipColors } from '@/constants/theme';
import { uncappedText } from '@/features/nutrition/test-utils';
import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { saveAnswers } from '@/features/onboarding/saved-answers';
import { startPlan } from '@/features/workouts/data/plan-repo';
import { WorkoutsProvider } from '@/features/workouts/data/store';
import { DbContext } from '@/lib/db/context';
import { getJson, setJson } from '@/lib/db/kv';
import { migrate } from '@/lib/db/migrate';
import { serialized } from '@/lib/db/serial';
import { createTestDb } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import LibraryScreen from './library-screen';
import { MOVES } from './moves/profiles';
import { FormCheckProvider, type SetResult } from './store';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
  Redirect: () => null,
}));

const done = (id: string, move: SetResult['move'], reps: number, endedAt: number): SetResult => ({
  id,
  move,
  goal: { type: 'reps', reps: 10 },
  reps,
  records: [],
  endedAt,
});

/** A plan whose next workout, Push A, has two moves Form check knows and one it doesn't. */
const PLAN = {
  programId: 'push-pull-legs',
  name: 'Push, Pull, Legs',
  contentVersion: 1,
  reasons: [],
  workouts: [
    {
      name: 'Push A',
      short: 'Push',
      exercises: [
        { exerciseId: 'dumbbell-bench-press', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 },
        { exerciseId: 'leg-press', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90 },
        { exerciseId: 'lateral-raise', sets: 3, repsMin: 12, repsMax: 15, restSeconds: 60 },
      ],
    },
  ],
};

async function renderLibrary(results: SetResult[] = [], settings?: object, { plan = true } = {}) {
  const db: Db = await createTestDb();
  await migrate(db);
  if (results.length || settings) {
    await setJson(db, 'formCheck.results', results);
    if (settings) await setJson(db, 'formCheck.settings', settings);
  }
  if (plan) {
    await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30 });
    await setJson(db, FINISHED_KEY, true);
    await startPlan(db, PLAN);
  }
  const wrap = ({ children }: { children: ReactNode }) => (
    <DbContext value={serialized(db)}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            <FormCheckProvider>{children}</FormCheckProvider>
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>
  );
  await render(<LibraryScreen />, { wrapper: wrap });
  await screen.findByText('Form check');
  return db;
}

beforeEach(() => jest.clearAllMocks());

const curl = MOVES.find((m) => m.id === 'bicep-curl')!;

test('lists today\'s moves first, then recent, then all', async () => {
  await renderLibrary([done('a', 'bicep-curl', 8, 2)]);
  const headings = screen.getAllByRole('header').map((h) => h.props.children);
  expect(headings).toEqual(expect.arrayContaining(['Form check', "In today's workout", 'Recent', 'All moves']));
  const order = ["In today's workout", 'Recent', 'All moves'].map((h) => headings.indexOf(h));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(screen.getByText('Push A')).toBeOnTheScreen();
  expect(screen.getByText('3 × 8–12')).toBeOnTheScreen();
  expect(screen.getByText('3 × 12–15')).toBeOnTheScreen();
  expect(screen.getByText('Last: 8 of 10')).toBeOnTheScreen();
  // Every move is in All moves.
  for (const m of MOVES)
    expect(screen.getAllByLabelText(`How to do a ${m.name.toLowerCase()}`).length).toBeGreaterThan(0);
});

test('search narrows every section', async () => {
  await renderLibrary([done('a', 'bicep-curl', 8, 2)]);
  await fireEvent.changeText(screen.getByPlaceholderText('Search moves'), 'CURL');
  expect(screen.getAllByText('Bicep curl').length).toBeGreaterThan(0);
  expect(screen.queryByText('Bodyweight squat')).toBeNull();
  expect(screen.queryByText('Dumbbell bench press')).toBeNull();
});

/** A kind chip's fill and its label's colour. */
const chip = (name: string) => {
  const radio = screen.getByRole('radio', { name });
  return { fill: StyleSheet.flatten(radio.props.style).backgroundColor, text: StyleSheet.flatten(within(radio).getByText(name).props.style).color };
};

test('kind chips filter', async () => {
  await renderLibrary();
  expect(screen.getByRole('radio', { name: 'All' })).toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: 'Legs' }));
  expect(screen.getByRole('radio', { name: 'Legs' })).toBeChecked();
  // The chosen chip is filled with its ink; the rest, All too, keep their light wash.
  expect(chip('Legs')).toEqual({ fill: workoutChipColors.legs.ink, text: colors.onPrimary });
  expect(chip('All')).toEqual({ fill: colors.surfaceMuted, text: colors.text });
  expect(chip('Push')).toEqual({ fill: workoutChipColors.push.wash, text: workoutChipColors.push.ink });
  await fireEvent.press(screen.getByRole('radio', { name: 'All' }));
  expect(chip('All')).toEqual({ fill: colors.text, text: colors.onPrimary });
  expect(chip('Legs')).toEqual({ fill: workoutChipColors.legs.wash, text: workoutChipColors.legs.ink });
  await fireEvent.press(screen.getByRole('radio', { name: 'Legs' }));
  expect(screen.getAllByText('Bodyweight squat').length).toBeGreaterThan(0);
  expect(screen.queryByText('Bicep curl')).toBeNull();
});

test('legend hides for good after Got it', async () => {
  const db = await renderLibrary();
  expect(screen.getByText('What the camera can do')).toBeOnTheScreen();
  expect(screen.getByText('Counts your reps and coaches your form')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Got it, hide this' }));
  expect(await screen.findByText('Form check')).toBeOnTheScreen();
  expect(screen.queryByText('What the camera can do')).toBeNull();
  expect((await getJson<{ legendSeen: boolean }>(db, 'formCheck.settings'))?.legendSeen).toBe(true);
});

test('the legend stays when it is already seen', async () => {
  await renderLibrary([], { voice: 'out-loud', countAloud: true, lastSeconds: true, mutedCues: [], legendSeen: true });
  expect(screen.queryByText('What the camera can do')).toBeNull();
});

test('row opens setup or the guide by support level', async () => {
  await renderLibrary();
  await fireEvent.press(screen.getAllByText(curl.name)[0]);
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/form-check/[move]', params: { move: curl.id } });
  const guide = MOVES.find((m) => m.support === 'guide')!;
  await fireEvent.press(screen.getAllByText(guide.name)[0]);
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/form-check/guide/[move]', params: { move: guide.id } });
});

test('the (i) opens How to do it without navigating', async () => {
  await renderLibrary();
  await fireEvent.press(screen.getAllByLabelText('How to do a bicep curl')[0]);
  expect(await screen.findByText('Axel · How to do it')).toBeOnTheScreen();
  expect(router.push).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  expect(screen.queryByText('Axel · How to do it')).toBeNull();
});

test('all text is capped', async () => {
  await renderLibrary([done('a', 'bicep-curl', 8, 2)]);
  expect(uncappedText()).toEqual([]);
});

test('with no plan, there is no today section', async () => {
  await renderLibrary([], undefined, { plan: false });
  expect(screen.queryByText("In today's workout")).toBeNull();
  expect(screen.getByText('All moves')).toBeOnTheScreen();
});
