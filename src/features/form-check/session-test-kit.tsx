/**
 * What the session screen tests share: a fake camera, the app state, the providers around the
 * screen, and frames played on the fake clock. Each test file keeps its own `jest.mock` calls
 * (expo-router, Reanimated, safe area, `./pose-camera`).
 */
import { act, render } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import { createElement, type ReactNode } from 'react';
import { AppState, View, type AppStateStatus } from 'react-native';

import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { foodDb } from '@/features/nutrition/test-utils';
import type { Answers } from '@/features/onboarding/answers';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { serialized } from '@/lib/db/serial';
import type { Db } from '@/lib/db/types';

import type { AudioRoute, PermissionStatus, PoseCameraProps } from './pose-camera';
import { SessionScreen } from './session-screen';
import { DEFAULT_SETTINGS, FormCheckProvider, type FormCheckSettings } from './store';
import { curlFrames, FRAME_MS, type TimedFrame } from './synthetic-frames';

/** The props the fake camera last drew with, the permission it reports, and where sound plays. */
export const session = {
  camera: undefined as PoseCameraProps | undefined,
  status: 'granted' as PermissionStatus,
  route: 'speaker' as AudioRoute,
};
export const requestPermission = jest.fn<Promise<boolean>, []>();
export const permissionStatus = jest.fn((): PermissionStatus => session.status);
export const audioRoute = jest.fn(async (): Promise<AudioRoute> => session.route);
export const setVoiceActive = jest.fn<void, [boolean]>();

export const fake = () => ({
  Camera: (props: PoseCameraProps) => {
    session.camera = props;
    return createElement(View, { testID: 'pose-camera' });
  },
  requestPermission,
  permissionStatus,
  audioRoute,
  setVoiceActive,
});

const listeners = new Set<(state: AppStateStatus) => void>();
/** Counts tests, so frames from a test that timed out (jest doesn't stop it) can't reach the next one's camera. */
let testRun = 0;
/** The app moving between active, inactive and background. */
export const appState = (next: AppStateStatus) => [...listeners].forEach(listener => listener(next));

/** Fake timers from 1,000,000 ms, the camera allowed, and every AppState listener heard. */
export function prepareSessionTests() {
  beforeEach(() => {
    testRun++;
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(1_000_000);
    session.status = 'granted';
    session.camera = undefined;
    session.route = 'speaker';
    requestPermission.mockReset().mockResolvedValue(true);
    permissionStatus.mockReset().mockImplementation(() => session.status);
    audioRoute.mockReset().mockImplementation(async () => session.route);
    listeners.clear();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      listeners.add(listener);
      return { remove: () => { listeners.delete(listener); } };
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
}

type Setup = {
  /** Saved onboarding answers over the defaults, or null for none saved. */
  answers?: Partial<Answers> | null;
  /** Wraps the test database, e.g. with `failing(db, 'writes')`. */
  db?: (db: Db) => Db;
  /** Saved Form check settings over the defaults. */
  settings?: Partial<FormCheckSettings>;
};

/** Renders the session for a left-arm curl of 10 unless the route says otherwise; returns the database. */
export async function renderSession(route: Record<string, string> = {}, cam: ReturnType<typeof fake> | null = fake(), setup: Setup = {}) {
  (useLocalSearchParams as jest.Mock).mockReturnValue({ move: 'bicep-curl', side: 'left', goal: '10', ...route });
  const db = await foodDb({ answers: setup.answers === undefined ? { goal: 'Get stronger' } : setup.answers });
  if (setup.settings) await setJson(db, 'formCheck.settings', { ...DEFAULT_SETTINGS, ...setup.settings });
  const used = setup.db ? setup.db(db) : db;
  const wrap = ({ children }: { children: ReactNode }) => (
    <DbContext value={serialized(used)}>
      <NutritionSettingsProvider>
        <FormCheckProvider>{children}</FormCheckProvider>
      </NutritionSettingsProvider>
    </DbContext>
  );
  await render(<SessionScreen camera={cam} />, { wrapper: wrap });
  return db;
}

/** Sends the frames to the mounted camera, one every 125 ms of the (fake) clock. */
export async function play(count: number, frames: TimedFrame[] = curlFrames(0, { lead: 6000 })) {
  const run = testRun;
  for (let i = 0; i < count; i++) {
    if (run !== testRun) throw new Error('This test ended (timed out?) while it was still playing frames');
    // The frame and the clock moving on draw once, as they would on the phone.
    await act(() => {
      session.camera?.onPose({ nativeEvent: frames[i].frame });
      jest.advanceTimersByTime(FRAME_MS);
    });
  }
}
