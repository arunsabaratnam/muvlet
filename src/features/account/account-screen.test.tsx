import { Stack } from 'expo-router';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { CodeStep } from '@/features/onboarding/code-step';
import { SignUpStep } from '@/features/onboarding/sign-up-step';

import { AccountScreen } from './account-screen';
import { AuthProvider } from './auth-provider';
import { ERROR_TEXT } from './errors';
import { fakeAuth, fakeNativeSignIn, memoryLastUser } from './fake-auth';
import { PrivacyScreen } from './privacy-screen';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
// expo-router's test helpers swap in Reanimated's plain mock, which lacks useReducedMotion.
Object.assign(Reanimated, { useReducedMotion: () => true });

async function start(fake = fakeAuth(), lastUser = memoryLastUser()) {
  const app = renderRouter(
    {
      _layout: () => (
        <AuthProvider client={fake.client} native={fakeNativeSignIn()} lastUser={lastUser}>
          <Stack screenOptions={{ headerShown: false }} />
        </AuthProvider>
      ),
      '(tabs)/today/index': () => <Text>Today</Text>,
      '(tabs)/today/account': AccountScreen,
      'sign-in/index': () => <Text>Sign in</Text>,
      'onboarding/sign-up': SignUpStep,
      'onboarding/verify': CodeStep,
      privacy: PrivacyScreen,
    },
    { initialUrl: '/today/account' },
  );
  await app;
  return { fake, pathname: () => app.getPathname(), params: () => app.getSearchParams() };
}

const button = (name: string) => screen.getByRole('button', { name });

test('a signed-in person sees their email and can sign out', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { name: 'Ada', consent: 1 });
  await start(fake);
  expect(await screen.findByText('ada@example.com')).toBeOnTheScreen();
  expect(screen.getByText('Ada')).toBeOnTheScreen();
  await fireEvent.press(button('Sign out'));
  // Signed out. Where it lands is the gate's job (gate-flows.test.tsx); here the screen just settles.
  expect(await screen.findByText('Create an account to back up your data')).toBeOnTheScreen();
  expect(await fake.client.getSession()).toEqual({ status: 'none' });
});

test('deleting asks first, then deletes', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  await start(fake);
  await fireEvent.press(await screen.findByRole('button', { name: 'Delete account' }));
  expect(screen.getByText('Delete your account?')).toBeOnTheScreen();
  expect(fake.users.has('ada@example.com')).toBe(true); // nothing yet
  await fireEvent.press(button('Delete my account'));
  expect(await screen.findByText('Create an account to back up your data')).toBeOnTheScreen();
  expect(fake.users.has('ada@example.com')).toBe(false);
});

test('a failed delete says why and keeps the account', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  fake.failNext('deleteAccount', 'network');
  const app = await start(fake);
  await fireEvent.press(await screen.findByRole('button', { name: 'Delete account' }));
  await fireEvent.press(button('Delete my account'));
  expect(await screen.findByText(ERROR_TEXT.network)).toBeOnTheScreen();
  expect(app.pathname()).toBe('/today/account');
  expect(fake.users.has('ada@example.com')).toBe(true);
});

test('a guest is offered an account', async () => {
  const app = await start();
  expect(await screen.findByText('Create an account to back up your data')).toBeOnTheScreen();
  expect(button('Continue with Apple')).toBeDisabled(); // waits for consent
  await fireEvent.press(screen.getByRole('checkbox', { name: /Back up my health and fitness details/ }));
  await fireEvent.press(button('Continue with email'));
  expect(app.pathname()).toBe('/onboarding/sign-up');
  expect(app.params()).toMatchObject({ consent: '1', from: 'account' });
});

test('a guest who has an account can sign in', async () => {
  const app = await start();
  await fireEvent.press(await screen.findByRole('link', { name: 'I already have an account' }));
  expect(app.pathname()).toBe('/sign-in');
});

test('an expired session offers Sign in', async () => {
  const app = await start(fakeAuth(), memoryLastUser({ id: 'user-1', email: 'ada@example.com' }));
  expect(
    await screen.findByText("You've been signed out of ada@example.com. Sign in again to keep your account up to date."),
  ).toBeOnTheScreen();
  await fireEvent.press(button('Sign in'));
  expect(app.pathname()).toBe('/sign-in');
});

test('the privacy policy opens and is marked draft', async () => {
  const app = await start();
  await fireEvent.press(await screen.findByRole('link', { name: 'Privacy Policy' }));
  expect(app.pathname()).toBe('/privacy');
  expect(screen.getByText(/^Draft/)).toBeOnTheScreen();
  expect(screen.getByText('Where it’s kept')).toBeOnTheScreen();
});

test('signing up with email from Account comes back to Account, signed in', async () => {
  const fake = fakeAuth();
  const app = await start(fake);
  await fireEvent.press(await screen.findByRole('checkbox', { name: /Back up my health and fitness details/ }));
  await fireEvent.press(button('Continue with email'));
  await fireEvent.changeText(screen.getByLabelText('Email'), 'new@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'correct-horse-9');
  await fireEvent.press(button('Create account'));
  await waitFor(() => expect(app.pathname()).toBe('/onboarding/verify'));
  await fireEvent.changeText(screen.getByLabelText('8-digit code'), fake.codes.get('new@example.com')!);
  await waitFor(() => expect(app.pathname()).toBe('/today/account'));
  expect(await screen.findByText('new@example.com')).toBeOnTheScreen();
  expect(fake.users.get('new@example.com')?.consent).toBe(1);
});
