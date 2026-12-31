import { Stack } from 'expo-router';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { migrate } from '@/lib/db/migrate';
import { createTestDb } from '@/lib/db/test-db';

import { AccountScreen } from './account-screen';
import { AuthProvider } from './auth-provider';
import { ERROR_TEXT } from './errors';
import { fakeAuth, fakeNativeSignIn, memoryLastUser } from './fake-auth';
import { CreditsScreen } from './credits-screen';
import { PrivacyScreen } from './privacy-screen';
import { RootStack } from './root-stack';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn(async () => {}) }));
// expo-router's test helpers swap in Reanimated's plain mock, which lacks useReducedMotion.
Object.assign(Reanimated, { useReducedMotion: () => true });

/** Account behind the real gate, for someone signed in on a phone that finished onboarding. */
async function start(fake: ReturnType<typeof fakeAuth>) {
  const db = await createTestDb();
  await migrate(db);
  await setJson(db, FINISHED_KEY, true);
  const app = renderRouter(
    {
      _layout: () => (
        <AuthProvider client={fake.client} native={fakeNativeSignIn()} lastUser={memoryLastUser()}>
          <DbContext value={db}>
            <OnboardingFinishedProvider>
              <NutritionSettingsProvider>
                <RootStack />
              </NutritionSettingsProvider>
            </OnboardingFinishedProvider>
          </DbContext>
        </AuthProvider>
      ),
      index: () => <Text>Welcome</Text>,
      '(tabs)/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
      '(tabs)/today/index': () => <Text>Today</Text>,
      '(tabs)/today/account': AccountScreen,
      'sign-in/index': () => <Text>Sign in</Text>,
      consent: () => <Text>Consent</Text>,
      'log/index': () => <Text>Log</Text>,
      'badge/[id]': () => <Text>Badge</Text>,
      privacy: PrivacyScreen,
      credits: CreditsScreen,
    },
    { initialUrl: '/today/account' },
  );
  await app;
  return { fake, pathname: () => app.getPathname() };
}

const button = (name: string) => screen.getByRole('button', { name });

function adaSignedIn(fields = {}) {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1, ...fields });
  return fake;
}

test('a signed-in person sees their email and can sign out, to Welcome', async () => {
  const fake = adaSignedIn({ name: 'Ada' });
  const app = await start(fake);
  expect(await screen.findByText('ada@example.com')).toBeOnTheScreen();
  expect(screen.getByText('Ada')).toBeOnTheScreen();
  await fireEvent.press(button('Sign out'));
  await waitFor(() => expect(app.pathname()).toBe('/'));
  expect(await fake.client.getSession()).toEqual({ status: 'none' });
});

test('deleting asks first, then deletes, to Welcome', async () => {
  const fake = adaSignedIn();
  const app = await start(fake);
  await fireEvent.press(await screen.findByRole('button', { name: 'Delete account' }));
  expect(screen.getByText('Delete your account?')).toBeOnTheScreen();
  expect(fake.users.has('ada@example.com')).toBe(true); // nothing yet
  await fireEvent.press(button('Delete my account'));
  await waitFor(() => expect(app.pathname()).toBe('/'));
  expect(fake.users.has('ada@example.com')).toBe(false);
});

test('a failed delete says why and keeps the account', async () => {
  const fake = adaSignedIn();
  fake.failNext('deleteAccount', 'network');
  const app = await start(fake);
  await fireEvent.press(await screen.findByRole('button', { name: 'Delete account' }));
  await fireEvent.press(button('Delete my account'));
  expect(await screen.findByText(ERROR_TEXT.network)).toBeOnTheScreen();
  expect(app.pathname()).toBe('/today/account');
  expect(fake.users.has('ada@example.com')).toBe(true);
});

test('the privacy policy opens and is marked draft', async () => {
  const app = await start(adaSignedIn());
  await fireEvent.press(await screen.findByRole('link', { name: 'Privacy Policy' }));
  expect(app.pathname()).toBe('/privacy');
  expect(screen.getByText(/^Draft/)).toBeOnTheScreen();
  expect(screen.getByText('Where it’s kept')).toBeOnTheScreen();
});

test('the credits name where the exercise drawings come from', async () => {
  const app = await start(adaSignedIn());
  await fireEvent.press(await screen.findByRole('link', { name: 'Credits' }));
  expect(app.pathname()).toBe('/credits');
  expect(screen.getByText(/Everkinetic \(Greg Priday\), CC BY-SA 4\.0/)).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'The licence' })).toBeOnTheScreen();
});
