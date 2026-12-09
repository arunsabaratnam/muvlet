import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import OnboardingEntry from '@/app/onboarding/index';
import SignInLayout from '@/app/sign-in/_layout';
import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { FINISHED_KEY, OnboardingFinishedProvider, REACHED_PLAN_KEY, useOnboardingFinished } from '@/features/onboarding/finished';
import { ANSWERS_KEY } from '@/features/onboarding/saved-answers';
import { SignUpStep } from '@/features/onboarding/sign-up-step';
import { CodeStep } from '@/features/onboarding/code-step';
import OnboardingLayout from '@/features/onboarding/onboarding-layout';
import { SaveStep } from '@/features/onboarding/plan-steps';
import { RemindersStep } from '@/features/onboarding/reminders-step';
import type { NativeSignIn } from '@/lib/auth/native-sign-in';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { migrate } from '@/lib/db/migrate';
import { createTestDb } from '@/lib/db/test-db';

import { AccountScreen } from './account-screen';
import { AuthProvider } from './auth-provider';
import { ConsentScreen } from './consent-screen';
import { fakeAuth, fakeNativeSignIn, memoryLastUser, tokenFor } from './fake-auth';
import { ForgotScreen, NewPasswordScreen, SignInCodeScreen } from './forgot-screens';
import { RootStack } from './root-stack';
import { SignInScreen } from './sign-in-screen';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
// Rive is native code that doesn't run in Jest.
jest.mock('@/features/welcome/coach', () => ({ Coach: () => null }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: async () => null,
  requestPermissionsAsync: async () => ({ granted: false }),
}));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn(async () => {}) }));
Object.assign(Reanimated, { useReducedMotion: () => true });

/*
 * The whole app's gate (sign-in-required design): the real root stack, sign-in and consent
 * screens and the onboarding steps around Save your plan, with stand-ins for the rest.
 */

const welcomeRendered = jest.fn();
const privacyRendered = jest.fn();
function Welcome() {
  welcomeRendered();
  return <Text>Get started</Text>;
}
function Privacy() {
  privacyRendered();
  return <Text>Privacy</Text>;
}
function TodayStub() {
  return <Text>{useOnboardingFinished().justFinished ? 'Today, first day' : 'Today'}</Text>;
}

type Start = {
  fake?: ReturnType<typeof fakeAuth>;
  native?: NativeSignIn;
  lastUser?: ReturnType<typeof memoryLastUser>;
  finished?: boolean;
  /** The person accepted their plan on this phone (the quiz is done). */
  reachedPlan?: boolean;
  /** Answers already saved on this phone. */
  answers?: object;
  url?: string;
};

async function start({
  fake = fakeAuth(),
  native = fakeNativeSignIn(),
  lastUser = memoryLastUser(),
  finished = false,
  reachedPlan = false,
  answers,
  url = '/',
}: Start = {}) {
  welcomeRendered.mockClear();
  privacyRendered.mockClear();
  const db = await createTestDb();
  await migrate(db);
  if (finished) await setJson(db, FINISHED_KEY, true);
  if (reachedPlan) await setJson(db, REACHED_PLAN_KEY, true);
  if (answers) await setJson(db, ANSWERS_KEY, answers);
  const app = renderRouter(
    {
      _layout: () => (
        <AuthProvider client={fake.client} native={native} lastUser={lastUser}>
          <DbContext value={db}>
            <OnboardingFinishedProvider>
              <NutritionSettingsProvider>
                <RootStack />
              </NutritionSettingsProvider>
            </OnboardingFinishedProvider>
          </DbContext>
        </AuthProvider>
      ),
      index: Welcome,
      '(tabs)/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
      '(tabs)/today/index': TodayStub,
      '(tabs)/today/account': AccountScreen,
      'onboarding/_layout': OnboardingLayout,
      'onboarding/index': OnboardingEntry,
      'onboarding/intro': () => <Text>Intro</Text>,
      'onboarding/save': SaveStep,
      'onboarding/sign-up': SignUpStep,
      'onboarding/verify': CodeStep,
      'onboarding/reminders': RemindersStep,
      consent: ConsentScreen,
      'sign-in/_layout': SignInLayout,
      'sign-in/index': SignInScreen,
      'sign-in/forgot': ForgotScreen,
      'sign-in/code': SignInCodeScreen,
      'sign-in/new-password': NewPasswordScreen,
      'log/index': () => <Text>Log</Text>,
      'badge/[id]': () => <Text>Badge</Text>,
      privacy: Privacy,
    },
    { initialUrl: url },
  );
  await app;
  return { fake, db, pathname: () => app.getPathname() };
}

const button = (name: string) => screen.getByRole('button', { name });
const ada = { id: 'user-1', email: 'ada@example.com' };

test('a signed-in launch never shows Welcome, or anything else before Today', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  const app = await start({ fake, lastUser: memoryLastUser(ada), finished: true });
  await waitFor(() => expect(app.pathname()).toBe('/today'));
  expect(screen.getByText('Today')).toBeOnTheScreen();
  expect(welcomeRendered).not.toHaveBeenCalled();
  expect(privacyRendered).not.toHaveBeenCalled(); // the one screen open while loading, if anything rendered then
});

test('an offline launch opens Today', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  fake.goOffline();
  const app = await start({ fake, lastUser: memoryLastUser(ada), finished: true });
  await waitFor(() => expect(app.pathname()).toBe('/today'));
  expect(welcomeRendered).not.toHaveBeenCalled();
});

test("a slow launch shows nothing until it knows who's signed in", async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  fake.goOffline('hangs'); // Supabase still retrying: the launch waits its full 1.5 seconds
  const app = await start({ fake, lastUser: memoryLastUser(ada), finished: true });
  await waitFor(() => expect(app.pathname()).toBe('/today'), { timeout: 4000 });
  expect(welcomeRendered).not.toHaveBeenCalled();
  expect(privacyRendered).not.toHaveBeenCalled();
});

test('signed out, the app opens on Welcome', async () => {
  const app = await start();
  await waitFor(() => expect(screen.getByText('Get started')).toBeOnTheScreen());
  expect(app.pathname()).toBe('/');
});

test('signing in on Save your plan goes on to Reminders', async () => {
  const app = await start({ native: fakeNativeSignIn({ apple: tokenFor('new@example.com') }), reachedPlan: true, url: '/onboarding/save' });
  await waitFor(() => expect(screen.getByText('Save your plan')).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('checkbox', { name: /Back up my health and fitness details/ }));
  await fireEvent.press(button('Continue with Apple'));
  await waitFor(() => expect(app.pathname()).toBe('/onboarding/reminders'));
});

test('leaving Reminders opens Today on the first day', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  const app = await start({ fake, lastUser: memoryLastUser(ada), url: '/onboarding/reminders' });
  await waitFor(() => expect(screen.getByText('Not now')).toBeOnTheScreen());
  await fireEvent.press(screen.getByText('Not now'));
  await waitFor(() => expect(app.pathname()).toBe('/today'));
  expect(screen.getByText('Today, first day')).toBeOnTheScreen();
});

test('signing in on a phone that never finished onboarding runs the quiz', async () => {
  const fake = fakeAuth();
  fake.addUser('ada@example.com', { password: 'correct-horse-9', consent: 1 });
  const app = await start({ fake, url: '/sign-in' });
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ada@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'correct-horse-9');
  await fireEvent.press(button('Sign in'));
  await waitFor(() => expect(app.pathname()).toBe('/onboarding/intro'));
});

test('consent needed shows only the consent screen, even after Back', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com');
  const app = await start({ fake, lastUser: memoryLastUser(ada), finished: true });
  await waitFor(() => expect(app.pathname()).toBe('/consent'));
  await act(async () => {
    if (router.canGoBack()) router.back();
  });
  await waitFor(() => expect(app.pathname()).toBe('/consent'));
});

test('the consent screen has no Back', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com');
  const app = await start({ fake, lastUser: memoryLastUser(ada), finished: true });
  await waitFor(() => expect(app.pathname()).toBe('/consent'));
  expect(screen.queryByLabelText('Back')).toBeNull();
});

test('giving consent opens the app', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com');
  const app = await start({ fake, lastUser: memoryLastUser(ada), finished: true });
  await waitFor(() => expect(app.pathname()).toBe('/consent'));
  await fireEvent.press(screen.getByRole('checkbox', { name: /Back up my health and fitness details/ }));
  await fireEvent.press(button('Continue'));
  await waitFor(() => expect(app.pathname()).toBe('/today'));
});

test('"Not now" on consent signs out to Welcome', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com');
  const app = await start({ fake, lastUser: memoryLastUser(ada), finished: true });
  await waitFor(() => expect(app.pathname()).toBe('/consent'));
  await fireEvent.press(screen.getByText('Not now'));
  await waitFor(() => expect(app.pathname()).toBe('/'));
  expect(fake.calls).toContain('signOut');
});

test('expired opens Sign in with the email filled in', async () => {
  const app = await start({ lastUser: memoryLastUser(ada), finished: true });
  await waitFor(() => expect(app.pathname()).toBe('/sign-in'));
  expect(screen.getByLabelText('Email').props.value).toBe('ada@example.com');
  expect(welcomeRendered).not.toHaveBeenCalled();
});

test('signing out from Account lands on Welcome', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  const app = await start({ fake, lastUser: memoryLastUser(ada), finished: true, url: '/today/account' });
  await waitFor(() => expect(button('Sign out')).toBeOnTheScreen());
  await fireEvent.press(button('Sign out'));
  await waitFor(() => expect(app.pathname()).toBe('/'));
});

test('deleting the account from Account lands on Welcome', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  const app = await start({ fake, lastUser: memoryLastUser(ada), finished: true, url: '/today/account' });
  await waitFor(() => expect(screen.getByText('Delete account')).toBeOnTheScreen());
  await fireEvent.press(screen.getByText('Delete account'));
  await fireEvent.press(button('Delete my account'));
  await waitFor(() => expect(app.pathname()).toBe('/'));
  expect(fake.users.has('ada@example.com')).toBe(false);
});

test('a recovery code leads to choosing a new password, then the app', async () => {
  const fake = fakeAuth();
  fake.addUser('ada@example.com', { password: 'correct-horse-9', consent: 1 });
  const app = await start({ fake, finished: true, url: '/sign-in/forgot' });
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ada@example.com');
  await fireEvent.press(button('Send code'));
  await waitFor(() => expect(app.pathname()).toBe('/sign-in/code'));
  await fireEvent.changeText(screen.getByLabelText('8-digit code'), fake.codes.get('ada@example.com')!);
  await waitFor(() => expect(app.pathname()).toBe('/sign-in/new-password'));
  await fireEvent.changeText(screen.getByLabelText('New password'), 'battery-staple-7');
  await fireEvent.press(button('Save password'));
  await waitFor(() => expect(app.pathname()).toBe('/today'));
});

// From the final review (I-1 to I-4, M-1).

test('expired offers another account, back to Welcome', async () => {
  const lastUser = memoryLastUser(ada);
  const app = await start({ lastUser, finished: true });
  await waitFor(() => expect(app.pathname()).toBe('/sign-in'));
  await fireEvent.press(screen.getByRole('link', { name: 'Use a different account' }));
  await waitFor(() => expect(app.pathname()).toBe('/'));
  expect(await lastUser.get()).toBeNull();
});

test('a signed-in relaunch partway through the quiz goes back to the quiz', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  const app = await start({ fake, lastUser: memoryLastUser(ada), answers: { goal: 'strength' } });
  await waitFor(() => expect(app.pathname()).toBe('/onboarding/intro'));
});

test('a signed-in relaunch after accepting the plan picks up at Reminders', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  const app = await start({ fake, lastUser: memoryLastUser(ada), reachedPlan: true, answers: { goal: 'strength' } });
  await waitFor(() => expect(app.pathname()).toBe('/onboarding/reminders'));
});

test("signing in from the sign-up form's Sign in link goes on to Reminders", async () => {
  const fake = fakeAuth();
  fake.addUser('ada@example.com', { password: 'correct-horse-9', consent: 1 });
  const app = await start({ fake, reachedPlan: true, url: '/onboarding/save' });
  await fireEvent.press(screen.getByRole('checkbox', { name: /Back up my health and fitness details/ }));
  await fireEvent.press(button('Continue with email'));
  await waitFor(() => expect(app.pathname()).toBe('/onboarding/sign-up'));
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ada@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'correct-horse-9');
  await fireEvent.press(button('Create account'));
  await fireEvent.press(await screen.findByRole('link', { name: 'Sign in' }));
  await waitFor(() => expect(app.pathname()).toBe('/sign-in'));
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ada@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'correct-horse-9');
  await fireEvent.press(button('Sign in'));
  await waitFor(() => expect(app.pathname()).toBe('/onboarding/reminders'));
  expect(router.canGoBack()).toBe(false); // the sign-up form isn't left underneath
});

test("a guest can't open Reminders by link", async () => {
  const app = await start({ url: '/onboarding/reminders' });
  await waitFor(() => expect(app.pathname()).not.toBe('/onboarding/reminders'));
  expect(app.pathname()).toBe('/onboarding/intro');
});

test('Sign in shows the agreement, since Apple and Google can make an account there', async () => {
  await start({ url: '/sign-in' });
  expect(await screen.findByText("By continuing you agree to the Terms of Use and Muvlet's Privacy Policy.")).toBeOnTheScreen();
});
