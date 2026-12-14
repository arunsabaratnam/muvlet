import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useEffect } from 'react';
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
import { EditWorkoutScreen } from './edit-workout-screen';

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

const PLAN = {
  programId: 'full-body-starter',
  name: 'Full Body Starter',
  contentVersion: 1,
  reasons: [],
  workouts: [
    {
      name: 'Full body B',
      short: 'B',
      exercises: [
        { exerciseId: 'leg-press', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 120 },
        { exerciseId: 'close-grip-pulldown', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 120 },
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

async function open() {
  const db: Db = serialized(await createTestDb());
  await prepareDb(db);
  await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30 });
  await setJson(db, FINISHED_KEY, true);
  await startPlan(db, PLAN);
  const workoutId = (await getActivePlan(db))!.workouts[0].id;
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            <EditWorkoutScreen workoutId={workoutId} />
            <Probe />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  await screen.findByDisplayValue('Full body B');
  const saved = async () => (await getActivePlan(db))!.workouts[0];
  return { db, workoutId, saved };
}

beforeEach(() => jest.clearAllMocks());

test('each exercise shows its sets, reps and rest', async () => {
  await open();
  expect(screen.getByText('Leg press')).toBeOnTheScreen();
  expect(screen.getAllByText('3 sets')).toHaveLength(2);
  expect(screen.getByText('10–12 reps')).toBeOnTheScreen();
  expect(screen.getAllByText('Rest 2:00')).toHaveLength(2);
});

test('4 sets in the targets sheet, then Save, writes 4', async () => {
  const { saved } = await open();
  await fireEvent.press(screen.getAllByText('3 sets')[0]);
  await fireEvent.press(await screen.findByLabelText('More sets'));
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByText('4 sets')).toBeOnTheScreen();
  expect((await saved()).exercises[0].sets).toBe(3);
  await fireEvent.press(screen.getByText('Save'));
  expect((await saved()).exercises[0].sets).toBe(4);
  expect(router.back).toHaveBeenCalled();
});

test('reps never cross, and rest moves in 15 seconds', async () => {
  const { saved } = await open();
  await fireEvent.press(screen.getByText('10–12 reps'));
  for (let i = 0; i < 4; i++) await fireEvent.press(await screen.findByLabelText('More reps, lowest'));
  await fireEvent.press(screen.getByLabelText('Less rest'));
  await fireEvent.press(screen.getByText('Done'));
  await fireEvent.press(screen.getByText('Save'));
  expect((await saved()).exercises[0]).toMatchObject({ repsMin: 12, repsMax: 12, restSeconds: 105 });
});

test('removing an exercise drops it on Save', async () => {
  const { saved } = await open();
  await fireEvent.press(screen.getByLabelText('Remove Leg press'));
  expect(screen.queryByText('Leg press')).toBeNull();
  await fireEvent.press(screen.getByText('Save'));
  expect((await saved()).exercises.map((e) => e.exerciseId)).toEqual(['close-grip-pulldown']);
});

test('exercises picked in the library join with default targets', async () => {
  const { saved, workoutId } = await open();
  await fireEvent.press(screen.getByText('+ Add exercises'));
  expect(router.push).toHaveBeenCalledWith('/workouts/exercises?pick=1');
  expect(store.pick.target).toEqual({ kind: 'workout', workoutId });
  await act(() => store.pick.finish(['lateral-raise']));
  expect(await screen.findByText('Lateral raise')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Save'));
  expect((await saved()).exercises.at(-1)).toMatchObject({
    exerciseId: 'lateral-raise',
    sets: 3,
    repsMin: 8,
    repsMax: 12,
    restSeconds: content.config.defaultRestSeconds,
  });
});

test('Move down reorders, and the new name saves', async () => {
  const { saved } = await open();
  await fireEvent(screen.getByLabelText('Leg press, 3 sets of 10–12 reps'), 'accessibilityAction', { nativeEvent: { actionName: 'moveDown' } });
  await fireEvent.changeText(screen.getByLabelText('Workout name'), 'Legs and back');
  await fireEvent.press(screen.getByText('Save'));
  const workout = await saved();
  expect(workout.name).toBe('Legs and back');
  expect(workout.exercises.map((e) => e.exerciseId)).toEqual(['close-grip-pulldown', 'leg-press']);
});

test('Delete workout asks first', async () => {
  const { db } = await open();
  await fireEvent.press(screen.getByText('Delete workout'));
  expect((await getActivePlan(db))!.workouts).toHaveLength(1);
  await fireEvent.press(await screen.findByText('Delete'));
  expect((await getActivePlan(db))!.workouts).toHaveLength(0);
  expect(router.back).toHaveBeenCalled();
});

test('leaving with no edits writes nothing', async () => {
  const { db, workoutId } = await open();
  const before = await db.getFirstAsync<{ updated_at: string }>('SELECT updated_at FROM user_workout WHERE id = ?', workoutId);
  await fireEvent.press(screen.getByLabelText('Back to Edit plan'));
  expect(router.back).toHaveBeenCalled();
  expect(await db.getFirstAsync('SELECT updated_at FROM user_workout WHERE id = ?', workoutId)).toEqual(before);
});

test('a change made elsewhere while the screen is open isn’t written over', async () => {
  const { workoutId, saved } = await open();
  await act(() =>
    store.saveWorkoutExercises(workoutId, [{ exerciseId: 'leg-press', sets: 5, repsMin: 10, repsMax: 12, restSeconds: 120 }]),
  );
  expect(await screen.findByText('5 sets')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Back to Edit plan'));
  expect((await saved()).exercises.map((e) => [e.exerciseId, e.sets])).toEqual([['leg-press', 5]]);
});

test('leaving by a swipe or the system back still saves the edits', async () => {
  const { saved } = await open();
  await fireEvent.press(screen.getByLabelText('Remove Leg press'));
  screen.unmount();
  await act(async () => {});
  expect((await saved()).exercises.map((e) => e.exerciseId)).toEqual(['close-grip-pulldown']);
});
