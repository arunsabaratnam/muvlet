import { act, render } from '@testing-library/react-native';
import { useEffect } from 'react';

import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { saveAnswers } from '@/features/onboarding/saved-answers';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { prepareDb } from '@/lib/db/prepare';
import { serialized } from '@/lib/db/serial';
import { createTestDb } from '@/lib/db/test-db';

import { startLiveSession } from '../data/session-repo';
import { useWorkouts, WorkoutsProvider, type WorkoutsStore } from '../data/store';
import { CloseWhenEnded } from './close-when-ended';
import { emptySession } from './model';

const mockGoBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
  useNavigation: () => ({ canGoBack: () => true, goBack: mockGoBack }),
}));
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

async function open({ live }: { live: boolean }) {
  const db = serialized(await createTestDb());
  await prepareDb(db);
  await saveAnswers(db, { ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30 });
  await setJson(db, FINISHED_KEY, true);
  if (live) await startLiveSession(db, emptySession(new Date()));
  await render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <NutritionSettingsProvider>
          <WorkoutsProvider>
            <CloseWhenEnded />
            <Probe />
          </WorkoutsProvider>
        </NutritionSettingsProvider>
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  await act(async () => {});
}

beforeEach(() => jest.clearAllMocks());

test('opened with no workout running, it closes at once', async () => {
  await open({ live: false });
  expect(mockGoBack).toHaveBeenCalledTimes(1);
});

test('it stays open while the workout runs, and closes once when it ends', async () => {
  await open({ live: true });
  expect(mockGoBack).not.toHaveBeenCalled();
  await act(() => store.finishSession({ notes: '', updateWorkout: false }));
  await act(async () => {});
  expect(mockGoBack).toHaveBeenCalledTimes(1);
});
