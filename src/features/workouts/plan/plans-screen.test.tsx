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

import { getActivePlan } from '../data/plan-repo';
import { getLiveSession } from '../data/session-repo';
import { useWorkouts, WorkoutsProvider, type WorkoutsStore } from '../data/store';
import { PlanScreen } from './plan-screen';
import { PlansScreen } from './plans-screen';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() } }));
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

/** A gym member on 3 days whose plan (Full Body Starter) was built on first load. */
async function open(children: ReactNode, ready: RegExp = /Push, Pull, Legs/) {
  const db: Db = serialized(await createTestDb());
  await prepareDb(db);
  await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', experience: 'Tried it a few times', aboutDone: true, age: 30, days: [1, 3, 5] });
  await setJson(db, FINISHED_KEY, true);
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            {children}
            <Probe />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  await screen.findAllByText(ready);
  return db;
}

const card = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name},`) });

beforeEach(() => jest.clearAllMocks());

test('every plan, with where, days and minutes; yours and the best fit marked', async () => {
  await open(<PlansScreen />);
  expect(screen.getByText('All plans')).toBeOnTheScreen();
  expect(within(card('Full Body Starter')).getByText('Your plan')).toBeOnTheScreen();
  expect(within(card('Full Body Starter')).getByText('Best fit for you')).toBeOnTheScreen();
  expect(within(card('Bodyweight Basics')).getByText(/^No equipment · 2–3 days · \d+(–\d+)? min$/)).toBeOnTheScreen();
  expect(within(card('Bodyweight Basics')).getByText('Needs: nothing')).toBeOnTheScreen();
  expect(within(card('Push, Pull, Legs')).getByText('Each muscle once a week')).toBeOnTheScreen();
  expect(within(card('Push, Pull, Legs')).getByText(/^Gym · 3 days · /)).toBeOnTheScreen();
});

test('Home shows only home plans', async () => {
  await open(<PlansScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Home' }));
  expect(screen.getByRole('button', { name: 'Home' })).toBeSelected();
  expect(card('Full Body at Home')).toBeOnTheScreen();
  expect(card('Bodyweight Basics')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /^Push, Pull, Legs,/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'No equipment' }));
  expect(screen.queryByRole('button', { name: /^Full Body at Home,/ })).toBeNull();
});

test('a plan card opens its page', async () => {
  await open(<PlansScreen />);
  await fireEvent.press(card('Push, Pull, Legs'));
  expect(router.push).toHaveBeenCalledWith('/workouts/plan/push-pull-legs');
});

test('a plan’s page: its facts and workouts, as built for this person', async () => {
  await open(<PlanScreen programId="push-pull-legs" />);
  expect(screen.getByText('Pushing moves, then pulling, then legs.')).toBeOnTheScreen();
  expect(screen.getByText('3 days a week')).toBeOnTheScreen();
  expect(screen.getByText('Each muscle once a week')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /^Push · \d exercises/ })).toBeExpanded();
  expect(screen.getByRole('button', { name: /^Pull · \d exercises/ })).not.toBeExpanded();
  await fireEvent.press(screen.getByRole('button', { name: /^Pull · \d exercises/ }));
  expect(screen.getByRole('button', { name: /^Pull · \d exercises/ })).toBeExpanded();
  expect(screen.getByText('Try the Pull workout once')).toBeOnTheScreen();
});

test('switching asks, then makes it the plan, with its first workout next', async () => {
  const db = await open(<PlanScreen programId="push-pull-legs" />);
  await fireEvent.press(screen.getByText('Switch to this plan'));
  expect(await screen.findByText('Switch to Push, Pull, Legs?')).toBeOnTheScreen();
  expect(screen.getByText('Switching keeps your history.')).toBeOnTheScreen();
  expect(screen.getByText('Keep Full Body Starter')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Switch plans'));
  const plan = (await getActivePlan(db))!;
  expect(plan.programId).toBe('push-pull-legs');
  expect(store.schedule.next!.id).toBe(plan.workouts[0].id);
  expect(router.dismissTo).toHaveBeenCalledWith('/workouts');
});

test('trying one workout records it outside the plan, and next stays the same', async () => {
  const db = await open(<PlanScreen programId="push-pull-legs" />);
  const before = store.schedule.next!.id;
  await fireEvent.press(screen.getByText('Try the Push workout once'));
  const live = (await getLiveSession(db))!;
  expect(live).toMatchObject({ name: 'Push', userProgramId: null, userWorkoutId: null, programId: 'push-pull-legs' });
  expect(router.push).toHaveBeenCalledWith('/workout');
  await act(() => store.finishSession({ notes: '', updateWorkout: false }));
  expect(store.schedule.next!.id).toBe(before);
});

test('your own plan’s page has no switch button', async () => {
  await open(<PlanScreen programId="full-body-starter" />, /Full Body Starter/);
  expect(screen.queryByText('Switch to this plan')).toBeNull();
  expect(screen.getByText('Your plan')).toBeOnTheScreen();
});
