import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, Text } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { saveAnswers } from '@/features/onboarding/saved-answers';
import { TabBar } from '@/features/tabs/tab-bar';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { prepareDb } from '@/lib/db/prepare';
import { serialized } from '@/lib/db/serial';
import { createTestDb } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { startRest } from '../data/rest-timer';
import { getLiveSession, startLiveSession } from '../data/session-repo';
import { WorkoutsProvider } from '../data/store';
import { emptySession } from './model';
import { useStartWorkout } from './start-workout';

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

const tabProps = {
  state: { index: 0, routes: [{ key: 'today-1', name: 'today' }, { key: 'workouts-1', name: 'workouts' }] },
  descriptors: { 'today-1': { options: { title: 'Today' } }, 'workouts-1': { options: { title: 'Workouts' } } },
  navigation: { emit: jest.fn(() => ({ defaultPrevented: false })), navigate: jest.fn() },
  insets: { top: 0, right: 0, bottom: 34, left: 0 },
} as unknown as ComponentProps<typeof TabBar>;

async function database({ live = true } = {}) {
  const db = serialized(await createTestDb());
  await prepareDb(db);
  await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30 });
  await setJson(db, FINISHED_KEY, true);
  if (live) await startLiveSession(db, { ...emptySession(new Date()), id: 'live', name: 'Full body B' });
  return db;
}

async function show(db: Db, children: React.ReactNode) {
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>{children}</WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
}

function Starter() {
  const { start, prompt } = useStartWorkout();
  return (
    <>
      <Pressable onPress={() => start('empty')}>
        <Text>Start empty</Text>
      </Pressable>
      {prompt}
    </>
  );
}

beforeEach(() => jest.clearAllMocks());

test('a workout in progress shows above the tabs, and opens on a press', async () => {
  await show(await database(), <TabBar {...tabProps} />);
  const bar = await screen.findByRole('button', { name: /^Full body B in progress/ });
  await fireEvent.press(bar);
  expect(router.push).toHaveBeenCalledWith('/workout');
});

test('the bar shows a running rest', async () => {
  const db = await database();
  await startRest(db, 90, 'leg-press', new Date());
  await show(db, <TabBar {...tabProps} />);
  expect(await screen.findByText(/^Rest 1:(29|30)$/)).toBeOnTheScreen();
});

test('no workout in progress, no bar', async () => {
  await show(await database({ live: false }), <TabBar {...tabProps} />);
  expect(await screen.findByRole('tab', { name: 'Today' })).toBeOnTheScreen();
  expect(screen.queryByText(/in progress/)).toBeNull();
});

test('starting with none in progress starts and opens the workout', async () => {
  const db = await database({ live: false });
  await show(db, <Starter />);
  await fireEvent.press(await screen.findByText('Start empty'));
  expect(router.push).toHaveBeenCalledWith('/workout');
  expect((await getLiveSession(db))!.name).toBe('Workout');
});

test('starting another offers Resume, which opens the one in progress', async () => {
  const db = await database();
  await show(db, <Starter />);
  await fireEvent.press(await screen.findByText('Start empty'));
  expect(await screen.findByText('Workout in progress')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Resume'));
  expect(router.push).toHaveBeenCalledWith('/workout');
  expect((await getLiveSession(db))!.id).toBe('live');
});

test('Discard and start throws the old one away and starts the new one', async () => {
  const db = await database();
  await show(db, <Starter />);
  await fireEvent.press(await screen.findByText('Start empty'));
  await fireEvent.press(await screen.findByText('Discard and start'));
  const live = await getLiveSession(db);
  expect(live!.id).not.toBe('live');
  expect(live!.name).toBe('Workout');
  expect(router.push).toHaveBeenCalledWith('/workout');
});
