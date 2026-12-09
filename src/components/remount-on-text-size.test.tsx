import { render } from '@testing-library/react-native';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { useEffect, type JSX } from 'react';
import { Dimensions, Text } from 'react-native';
import 'react-native-gesture-handler/jestSetup';
import * as Reanimated from 'react-native-reanimated';

import FoodLayout from '@/app/(tabs)/food/_layout';
import ProgressLayout from '@/app/(tabs)/progress/_layout';
import TodayLayout from '@/app/(tabs)/today/_layout';
import LogLayout from '@/app/log/_layout';
import { AuthProvider } from '@/features/account/auth-provider';
import { fakeAuth, fakeNativeSignIn, memoryLastUser } from '@/features/account/fake-auth';
import { OnboardingFinishedProvider } from '@/features/onboarding/finished';
import OnboardingLayout from '@/features/onboarding/onboarding-layout';
import { DbContext } from '@/lib/db/context';
import { migrate } from '@/lib/db/migrate';
import { createTestDb } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { RemountOnTextSize } from './remount-on-text-size';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
// Rive is native code that doesn't run in Jest.
jest.mock('@/features/welcome/coach', () => ({ Coach: () => null }));
Object.assign(Reanimated, { useReducedMotion: () => true });

let mounts = 0;

/** Counts how many times it has been put on screen. */
function Probe() {
  useEffect(() => {
    mounts += 1;
  }, []);
  return <Text>probe</Text>;
}

/** The phone's window as it would report a rotation or a text-size change. */
async function resize(changes: { width?: number; fontScale?: number }) {
  await act(async () => {
    const window = Dimensions.get('window');
    const screenSize = Dimensions.get('screen');
    Dimensions.set({ window: { ...window, ...changes }, screen: { ...screenSize, ...changes } });
  });
}

beforeEach(async () => {
  await resize({ width: 402, fontScale: 1 });
  mounts = 0;
});

test('a text-size change puts what it wraps on screen afresh; other size changes leave it', async () => {
  await render(
    <RemountOnTextSize>
      <Probe />
    </RemountOnTextSize>,
  );
  expect(mounts).toBe(1);
  await resize({ width: 500 });
  expect(mounts).toBe(1);
  await resize({ fontScale: 1.353 });
  expect(mounts).toBe(2);
  expect(screen.getByText('probe')).toBeOnTheScreen();
});

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await migrate(db);
});

test.each<[string, () => JSX.Element]>([
  ['Food', FoodLayout],
  ['Today', TodayLayout],
  ['Progress', ProgressLayout],
  ['Logging', LogLayout],
  [
    'Onboarding',
    // Onboarding's steps open and close with sign-in and the quiz's progress, so it sits inside both.
    () => (
      <AuthProvider client={fakeAuth().client} native={fakeNativeSignIn()} lastUser={memoryLastUser()}>
        <DbContext value={db}>
          <OnboardingFinishedProvider>
            <OnboardingLayout />
          </OnboardingFinishedProvider>
        </DbContext>
      </AuthProvider>
    ),
  ],
])('%s screens redraw at a new text size and stay where they are', async (_, Layout) => {
  const app = renderRouter(
    { _layout: Layout, index: () => <Text>first</Text>, page: Probe },
    { initialUrl: '/page' },
  );
  await app;
  expect(mounts).toBe(1);
  await resize({ fontScale: 1.353 });
  expect(mounts).toBe(2);
  expect(app.getPathname()).toBe('/page');
});
