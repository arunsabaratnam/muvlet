import { Stack } from 'expo-router';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';

import SignInLayout from '@/app/sign-in/_layout';
import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { FINISHED_KEY, OnboardingFinishedProvider } from '@/features/onboarding/finished';
import type { NativeSignIn } from '@/lib/auth/native-sign-in';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { migrate } from '@/lib/db/migrate';
import { createTestDb } from '@/lib/db/test-db';

import { AuthProvider } from './auth-provider';
import { ConsentScreen } from './consent-screen';
import { ERROR_TEXT } from './errors';
import { fakeAuth, fakeNativeSignIn, memoryLastUser, tokenFor } from './fake-auth';
import { SignInCodeScreen, ForgotScreen, NewPasswordScreen } from './forgot-screens';
import { RootStack } from './root-stack';
import { SignInScreen } from './sign-in-screen';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn(async () => {}) }));

async function start(fake = fakeAuth(), native: NativeSignIn = fakeNativeSignIn()) {
  const db = await createTestDb();
  await migrate(db);
  await setJson(db, FINISHED_KEY, true);
  const app = renderRouter(
    {
      _layout: () => (
        <AuthProvider client={fake.client} native={native} lastUser={memoryLastUser()}>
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
      'sign-in/_layout': SignInLayout,
      'sign-in/index': SignInScreen,
      'sign-in/forgot': ForgotScreen,
      'sign-in/code': SignInCodeScreen,
      'sign-in/new-password': NewPasswordScreen,
      consent: ConsentScreen,
      'log/index': () => <Text>Log</Text>,
      'badge/[id]': () => <Text>Badge</Text>,
      privacy: () => <Text>Privacy</Text>,
    },
    { initialUrl: '/sign-in' },
  );
  await app;
  return { fake, pathname: () => app.getPathname() };
}

const button = (name: string) => screen.getByRole('button', { name });

test('signing in with email goes to Today', async () => {
  const fake = fakeAuth();
  fake.addUser('ada@example.com', { password: 'correct-horse-9', consent: 1 });
  const app = await start(fake);
  expect(screen.getByText('Welcome back')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ada@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'correct-horse-9');
  await fireEvent.press(button('Sign in'));
  await waitFor(() => expect(app.pathname()).toBe('/today'));
});

test('signing in before finishing sign-up sends a new code, and the code signs in', async () => {
  const fake = fakeAuth();
  fake.addUser('ada@example.com', { password: 'correct-horse-9', confirmed: false });
  const app = await start(fake);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ada@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'correct-horse-9');
  await fireEvent.press(button('Sign in'));
  await waitFor(() => expect(app.pathname()).toBe('/sign-in/code'));
  expect(fake.calls).toContain('sendCode');
  await fireEvent.changeText(screen.getByLabelText('8-digit code'), fake.codes.get('ada@example.com')!);
  // The sign-up never got as far as recording consent, so it's asked for now.
  await waitFor(() => expect(app.pathname()).toBe('/consent'));
});

test('a wrong password says so', async () => {
  const fake = fakeAuth();
  fake.addUser('ada@example.com', { password: 'correct-horse-9', consent: 1 });
  const app = await start(fake);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ada@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'wrong-horse-9');
  await fireEvent.press(button('Sign in'));
  expect(await screen.findByText(ERROR_TEXT.invalid_credentials)).toBeOnTheScreen();
  expect(app.pathname()).toBe('/sign-in');
});

test('a first sign-in without consent asks for it', async () => {
  // Apple with no account yet makes one, so consent hasn't been given (Review Focus 1).
  const app = await start(fakeAuth(), fakeNativeSignIn({ apple: tokenFor('new@example.com') }));
  await fireEvent.press(button('Continue with Apple'));
  await waitFor(() => expect(app.pathname()).toBe('/consent'));
  // No box to tick: Continue agrees, as the fine print says.
  expect(screen.getByText("By continuing you agree to the Terms of Use and Muvlet's Privacy Policy.")).toBeOnTheScreen();
  expect(button('Continue')).toBeEnabled();
});

test('giving consent goes to Today', async () => {
  const fake = fakeAuth();
  const app = await start(fake, fakeNativeSignIn({ apple: tokenFor('new@example.com') }));
  await fireEvent.press(button('Continue with Apple'));
  await waitFor(() => expect(app.pathname()).toBe('/consent'));
  await fireEvent.press(button('Continue'));
  await waitFor(() => expect(app.pathname()).toBe('/today'));
  expect(fake.users.get('new@example.com')?.consent).toBe(1);
});

test('declining consent signs out, back to Welcome', async () => {
  const fake = fakeAuth();
  const app = await start(fake, fakeNativeSignIn({ apple: tokenFor('new@example.com') }));
  await fireEvent.press(button('Continue with Apple'));
  await waitFor(() => expect(app.pathname()).toBe('/consent'));
  await fireEvent.press(button('Not now'));
  await waitFor(() => expect(app.pathname()).toBe('/'));
  expect(await fake.client.getSession()).toEqual({ status: 'none' });
  expect(fake.users.get('new@example.com')?.consent).toBeNull();
});

test('forgot password: code, new password, then signed in', async () => {
  const fake = fakeAuth();
  fake.addUser('ada@example.com', { password: 'old-horse-99', consent: 1 });
  const app = await start(fake);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ada@example.com');
  await fireEvent.press(screen.getByRole('link', { name: 'Forgot password?' }));
  expect(app.pathname()).toBe('/sign-in/forgot');
  expect(screen.getByLabelText('Email').props.value).toBe('ada@example.com'); // carried over
  await fireEvent.press(button('Send code'));
  await waitFor(() => expect(app.pathname()).toBe('/sign-in/code'));
  await fireEvent.changeText(screen.getByLabelText('8-digit code'), fake.codes.get('ada@example.com')!);
  await waitFor(() => expect(app.pathname()).toBe('/sign-in/new-password'));
  await fireEvent.changeText(screen.getByLabelText('New password'), 'new-horse-99');
  await fireEvent.press(button('Save password'));
  await waitFor(() => expect(app.pathname()).toBe('/today'));
  expect(fake.users.get('ada@example.com')?.password).toBe('new-horse-99');
});

test('a new password must be 8 or more characters', async () => {
  const fake = fakeAuth();
  fake.addUser('ada@example.com', { password: 'old-horse-99', consent: 1 });
  await start(fake);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ada@example.com');
  await fireEvent.press(screen.getByRole('link', { name: 'Forgot password?' }));
  await fireEvent.press(button('Send code'));
  await waitFor(() => screen.getByLabelText('8-digit code'));
  await fireEvent.changeText(screen.getByLabelText('8-digit code'), fake.codes.get('ada@example.com')!);
  await waitFor(() => screen.getByLabelText('New password'));
  await fireEvent.changeText(screen.getByLabelText('New password'), 'short');
  expect(button('Save password')).toBeDisabled();
});
