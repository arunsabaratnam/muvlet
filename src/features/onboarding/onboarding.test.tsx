import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { State } from 'react-native-gesture-handler';
import 'react-native-gesture-handler/jestSetup';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import * as Reanimated from 'react-native-reanimated';

import { AuthProvider } from '@/features/account/auth-provider';
import { RootStack } from '@/features/account/root-stack';
import { ERROR_TEXT } from '@/features/account/errors';
import { fakeAuth, fakeNativeSignIn, memoryLastUser, tokenFor } from '@/features/account/fake-auth';
import { CodeStep } from './code-step';
import { NutritionSettingsProvider, useNutritionSettings } from '@/features/nutrition/settings-store';
import { getActivePlan } from '@/features/workouts/data/plan-repo';
import { WorkoutsProvider } from '@/features/workouts/data/store';
import type { NativeSignIn } from '@/lib/auth/native-sign-in';
import { DbContext } from '@/lib/db/context';
import { migrate } from '@/lib/db/migrate';
import { getJson, setJson } from '@/lib/db/kv';
import { createTestDb } from '@/lib/db/test-db';

import { FINISHED_KEY, OnboardingFinishedProvider, REACHED_PLAN_KEY, useOnboardingFinished } from './finished';
import OnboardingLayout from './onboarding-layout';
import { BuildStep, PlanStep, SaveStep } from './plan-steps';
import {
  AboutStep,
  DaysStep,
  ExperienceStep,
  GoalStep,
  IntroStep,
  KitStep,
  LimitsStep,
  MinutesStep,
  PlaceStep,
} from './questions';
import { RemindersStep } from './reminders-step';
import { SignUpStep } from './sign-up-step';
import { WHEEL_ROW } from './wheel-sheet';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn(async () => {}) }));
// Rive is native code that doesn't run in Jest.
jest.mock('@/features/welcome/coach', () => ({ Coach: () => null }));

// The phone's notification prompt, answered "Don't Allow".
const mockRequestPermissions = jest.fn(async () => ({ granted: false }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: async () => null,
  requestPermissionsAsync: () => mockRequestPermissions(),
  getPermissionsAsync: async () => ({ granted: false }),
  scheduleNotificationAsync: async () => 'note',
  cancelScheduledNotificationAsync: async () => {},
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

// expo-router's test helpers swap in Reanimated's plain mock, which lacks useReducedMotion.
// With reduced motion Rex's hello shows at once, so nothing types in the background.
Object.assign(Reanimated, { useReducedMotion: () => true });

/** Today as the app opens it after onboarding: on a new member's first day. */
function TodayStub() {
  return <Text>{useOnboardingFinished().justFinished ? 'Today, first day' : 'Today'}</Text>;
}

async function start(step = 'intro', native: NativeSignIn = fakeNativeSignIn(), fake = fakeAuth()) {
  const db = await createTestDb();
  await migrate(db);
  // A step after the plan means the plan was accepted on the way there.
  if (['save', 'sign-up', 'verify', 'reminders'].includes(step)) await setJson(db, REACHED_PLAN_KEY, true);
  const app = renderRouter(
    {
      _layout: () => (
        <AuthProvider client={fake.client} native={native} lastUser={memoryLastUser()}>
          <DbContext value={db}>
            <OnboardingFinishedProvider>
              <NutritionSettingsProvider>
                <WorkoutsProvider>
                  <RootStack />
                </WorkoutsProvider>
              </NutritionSettingsProvider>
            </OnboardingFinishedProvider>
          </DbContext>
        </AuthProvider>
      ),
      index: () => <Text>Welcome</Text>,
      '(tabs)/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
      '(tabs)/today/index': TodayStub,
      consent: () => <Text>Consent</Text>,
      'log/index': () => <Text>Log</Text>,
      'badge/[id]': () => <Text>Badge</Text>,
      privacy: () => <Text>Privacy</Text>,
      'sign-in/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
      'onboarding/_layout': OnboardingLayout,
      'onboarding/intro': IntroStep,
      'onboarding/goal': GoalStep,
      'onboarding/experience': ExperienceStep,
      'onboarding/days': DaysStep,
      'onboarding/place': PlaceStep,
      'onboarding/kit': KitStep,
      'onboarding/minutes': MinutesStep,
      'onboarding/about': AboutStep,
      'onboarding/limits': LimitsStep,
      'onboarding/build': BuildStep,
      'onboarding/plan': PlanStep,
      'onboarding/save': SaveStep,
      'onboarding/sign-up': SignUpStep,
      'onboarding/verify': CodeStep,
      'onboarding/reminders': RemindersStep,
      'sign-in/index': () => <Text>Sign in</Text>,
    },
    { initialUrl: `/onboarding/${step}` },
  );
  await app;
  return { fake, db, pathname: () => app.getPathname(), params: () => app.getSearchParams() };
}

/** Someone who made their account on Save your plan. */
function signedIn() {
  const fake = fakeAuth();
  fake.signedInAs('new@example.com', { consent: 1 });
  return fake;
}

// Every step keeps its Continue mounted underneath the next one, so press the last.
async function pressContinue() {
  await fireEvent.press(screen.getAllByText('Continue').at(-1)!);
}

// Opens each of height, weight and age and keeps the value it starts on.
async function pickDetails() {
  for (const label of ['Height', 'Weight', 'Age']) {
    await fireEvent.press(screen.getByRole('button', { name: `${label}, Choose` }));
    await fireEvent.press(screen.getByText('Done'));
  }
}

// From the intro to the last question, picking "Lose some fat".
async function answerEverything() {
  await pressContinue();
  await fireEvent.press(screen.getByText('Lose some fat'));
  await pressContinue();
  await fireEvent.press(screen.getByText('Never lifted'));
  await pressContinue();
  await pressContinue();
  await fireEvent.press(screen.getByText('At a gym'));
  await pressContinue();
  await pressContinue();
  await fireEvent.press(screen.getByText('Female'));
  await pickDetails();
  await pressContinue();
}

function isChecked(name: string) {
  return screen.getByRole('checkbox', { name }).props.accessibilityState.checked;
}

test('Continue waits for an answer', async () => {
  const app = await start('goal');
  expect(screen.getByText('What brings you to Muvlet?')).toBeOnTheScreen();

  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/goal');

  await fireEvent.press(screen.getByText('Get stronger'));
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/experience');
  expect(screen.getByText('How much have you lifted before?')).toBeOnTheScreen();
});

test('the day picker asks for 2 to 5 days', async () => {
  const app = await start('days');
  // Mon, Wed and Fri start ticked.
  expect(screen.queryByText(/Pick/)).toBeNull();

  await fireEvent.press(screen.getByRole('checkbox', { name: 'Monday' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Wednesday' }));
  expect(screen.getByText('Pick at least 2 days')).toBeOnTheScreen();
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/days');

  for (const day of ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday']) {
    await fireEvent.press(screen.getByRole('checkbox', { name: day }));
  }
  expect(screen.getByText('Pick up to 5 days')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('checkbox', { name: 'Sunday' }));
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/place');
});

test('a gym has the lot, so it skips straight to how long', async () => {
  const app = await start('place');
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/place');

  await fireEvent.press(screen.getByText('At a gym'));
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/minutes');
  expect(screen.getByText('How long can you train?')).toBeOnTheScreen();
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/about');
});

test("home asks what's there, and just my body clears the rest", async () => {
  const app = await start('place');
  await fireEvent.press(screen.getByText('A bit of both'));
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/kit');
  expect(screen.getByText("What's at home?")).toBeOnTheScreen();
  // Nothing is ticked for you.
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/kit');

  await fireEvent.press(screen.getByText('Dumbbells'));
  await fireEvent.press(screen.getByText('Bands'));
  await fireEvent.press(screen.getByText('Nothing, just my body'));
  expect(isChecked('Nothing, just my body')).toBe(true);
  expect(isChecked('Dumbbells')).toBe(false);
  expect(isChecked('Bands')).toBe(false);

  await fireEvent.press(screen.getByText('Pull-up bar'));
  expect(isChecked('Nothing, just my body')).toBe(false);
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/minutes');
});

test('more kit is found by group or search, or typed in', async () => {
  await start('kit');
  await fireEvent.press(screen.getByText('More kit'));
  expect(screen.getByText('Machines and racks')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Medicine ball'));
  expect(isChecked('Medicine ball')).toBe(true);
  // What you've ticked shows at the top, and can be taken off there.
  expect(screen.getByRole('button', { name: 'Remove Medicine ball' })).toBeOnTheScreen();

  // Searching finds the tiles too, so nothing is added twice.
  await fireEvent.changeText(screen.getByLabelText('Search kit'), 'bench');
  // The tile behind the finder, and the search result.
  expect(screen.getAllByRole('checkbox', { name: 'Bench' })).toHaveLength(2);
  expect(screen.queryByText(/Add “/)).not.toBeOnTheScreen();

  // A near match offers it, with adding your own as the quiet choice.
  await fireEvent.changeText(screen.getByLabelText('Search kit'), 'roller');
  expect(screen.getByRole('checkbox', { name: 'Foam roller' })).toBeOnTheScreen();
  expect(screen.getByText('Not it? Add “Roller” as your own')).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText('Search kit'), 'punching bag');
  await fireEvent.press(screen.getByText('Add “Punching bag”'));
  expect(screen.getByRole('button', { name: 'Remove Punching bag' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Done'));
  expect(screen.queryByLabelText('Search kit')).not.toBeOnTheScreen();
  // The More kit tile counts the extras, and they're listed under the tiles.
  expect(screen.getByText('2')).toBeOnTheScreen();
  expect(screen.getByText('Medicine ball')).toBeOnTheScreen();
  expect(screen.getByText('Punching bag')).toBeOnTheScreen();
});

test('going back to the same place keeps the kit ticked', async () => {
  const app = await start('place');
  await fireEvent.press(screen.getByText('At home'));
  await pressContinue();
  await fireEvent.press(screen.getByText('Bench'));
  await act(async () => fireEvent.press(screen.getAllByRole('button', { name: 'Back' }).at(-1)!));
  expect(app.pathname()).toBe('/onboarding/place');

  await fireEvent.press(screen.getByText('At home'));
  await pressContinue();
  expect(isChecked('Bench')).toBe(true);
});

test('About you needs Male or Female to continue, but can be skipped', async () => {
  const app = await start('about');
  expect(
    screen.getByText('Only used to set your food targets. Only you can see this.'),
  ).toBeOnTheScreen();

  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/about');

  await fireEvent.press(screen.getByText('Skip'));
  expect(app.pathname()).toBe('/onboarding/limits');
});

test('About you needs height, weight and age picked too', async () => {
  const app = await start('about');
  await fireEvent.press(screen.getByText('Male'));
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/about');
  await pickDetails();
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/limits');
});

test('each detail reads Choose until it is picked, then shows its value', async () => {
  await start('about');
  for (const row of ['Height, Choose', 'Weight, Choose', 'Age, Choose']) {
    expect(screen.getByRole('button', { name: row })).toBeOnTheScreen();
  }
  await fireEvent.press(screen.getByRole('button', { name: 'Age, Choose' }));
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByRole('button', { name: 'Age, 28' })).toBeOnTheScreen();
});

test('coming back to About you keeps the details picked', async () => {
  const app = await start('about');
  await fireEvent.press(screen.getByText('Male'));
  await pickDetails();
  await pressContinue();
  await act(async () => fireEvent.press(screen.getAllByRole('button', { name: 'Back' }).at(-1)!));
  expect(app.pathname()).toBe('/onboarding/about');
  expect(screen.getAllByRole('button', { name: 'Age, 28' }).length).toBeGreaterThan(0);
  expect(screen.queryByRole('button', { name: 'Age, Choose' })).toBeNull();
});

test('nothing to go easy on is one tap, and clears any areas picked', async () => {
  const app = await start('limits');
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/limits');

  await fireEvent.press(screen.getByText('Knees'));
  await fireEvent.press(screen.getByText('Lower back'));
  expect(isChecked('Knees')).toBe(true);
  expect(isChecked('Lower back')).toBe(true);

  await fireEvent.press(screen.getByText("I'm all good, nothing hurts"));
  expect(isChecked("I'm all good, nothing hurts")).toBe(true);
  expect(isChecked('Knees')).toBe(false);
  expect(isChecked('Lower back')).toBe(false);

  await fireEvent.press(screen.getByText('Ankles'));
  expect(isChecked("I'm all good, nothing hurts")).toBe(false);
  await pressContinue();
  expect(await screen.findByText('Your plan is ready!')).toBeOnTheScreen();
});

test('height, weight and age are picked on a wheel in a sheet', async () => {
  await start('about');
  // Units live in the sheets now, not on the screen.
  expect(screen.queryByText('kg')).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Height, Choose' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Weight, Choose' }));
  expect(screen.getByText('Your weight')).toBeOnTheScreen();
  await fireEvent(screen.getByRole('adjustable', { name: 'Weight' }), 'accessibilityAction', {
    nativeEvent: { actionName: 'increment' },
  });
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.queryByText('Your weight')).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Weight, 171 lb' })).toBeOnTheScreen();
});

test('a flick of the wheel picks the row it stops on', async () => {
  await start('about');
  await fireEvent.press(screen.getByRole('button', { name: 'Age, Choose' }));
  // The wheel's rows run from 14, so the 22nd row is 36.
  await fireEvent(screen.getByTestId('wheel'), 'momentumScrollEnd', {
    nativeEvent: { contentOffset: { y: WHEEL_ROW * 22 } },
  });
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByRole('button', { name: 'Age, 36' })).toBeOnTheScreen();
});

test('tapping a value on the wheel picks it', async () => {
  await start('about');
  await fireEvent.press(screen.getByRole('button', { name: 'Age, Choose' }));
  // Rows run from 14, so a tap inside the 22nd row is 36.
  await fireEvent.press(screen.getByTestId('wheel-rows'), {
    nativeEvent: { locationY: WHEEL_ROW * 22 + 10 },
  });
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByRole('button', { name: 'Age, 36' })).toBeOnTheScreen();
});

test('the sheet opens with the rows near the value, then fills in the rest', async () => {
  await start('about');
  await fireEvent.press(screen.getByRole('button', { name: 'Weight, Choose' }));
  expect(screen.getByText('165 lb')).toBeOnTheScreen();
  expect(screen.queryByText('80 lb')).not.toBeOnTheScreen();
  await waitFor(() => expect(screen.getByText('80 lb')).toBeOnTheScreen());
});

test('height switches between ft and cm, weight between lb and kg, each on its own', async () => {
  await start('about');

  await fireEvent.press(screen.getByRole('button', { name: 'Height, Choose' }));
  expect(screen.queryByText('lb')).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByText('cm'));
  expect(screen.getByRole('adjustable', { name: 'Height' })).toHaveAccessibilityValue({
    text: '175 cm',
  });
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByRole('button', { name: 'Height, 175 cm' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Weight, Choose' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Weight, Choose' }));
  expect(screen.queryByText('cm')).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByText('kg'));
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByRole('button', { name: 'Weight, 77 kg' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Height, 175 cm' })).toBeOnTheScreen();
});

// Drags the sheet by its grabber. A close it causes lands a moment later, so check with waitFor.
function dragSheet(down: number, velocity: number) {
  fireGestureHandler(getByGestureTestId('sheet-drag'), [
    { state: State.BEGAN, translationY: 0 },
    { state: State.ACTIVE, translationY: down / 2 },
    { state: State.ACTIVE, translationY: down },
    { state: State.END, translationY: down, velocityY: velocity },
  ]);
}

const sheetCloses = () =>
  waitFor(() => expect(screen.queryByText('Your weight')).not.toBeOnTheScreen(), {
    timeout: 300,
  });

test('dragging the sheet down closes it', async () => {
  await start('about');
  await fireEvent.press(screen.getByRole('button', { name: 'Weight, Choose' }));
  expect(screen.getByText('Your weight')).toBeOnTheScreen();

  dragSheet(300, 1200);
  await sheetCloses();
  expect(screen.getByRole('button', { name: 'Weight, 170 lb' })).toBeOnTheScreen();
});

test('a small, slow drag lets the sheet spring back', async () => {
  await start('about');
  await fireEvent.press(screen.getByRole('button', { name: 'Weight, Choose' }));
  dragSheet(40, 100);
  await expect(sheetCloses()).rejects.toThrow();
  expect(screen.getByText('Your weight')).toBeOnTheScreen();
});

test('the age sheet has no units switch', async () => {
  await start('about');
  await fireEvent.press(screen.getByRole('button', { name: 'Age, Choose' }));
  expect(screen.getByText('Your age')).toBeOnTheScreen();
  for (const unit of ['ft', 'cm', 'lb', 'kg']) {
    expect(screen.queryByText(unit)).not.toBeOnTheScreen();
  }
});

test('the whole flow ends on Today, with no way back into it', async () => {
  const app = await start('intro', fakeNativeSignIn({ apple: tokenFor('new@example.com') }));
  await answerEverything();
  expect(app.pathname()).toBe('/onboarding/limits');

  await fireEvent.press(screen.getByText('Knees'));
  await pressContinue();
  // With reduced motion the coaches build the plan at once.
  expect(await screen.findByText('Your plan is ready!')).toBeOnTheScreen();
  expect(screen.getByText('1,900')).toBeOnTheScreen();
  // The plan picked from the answers, and why.
  expect(screen.getByText('Full Body Starter')).toBeOnTheScreen();
  expect(screen.getByText('Picked from your answers')).toBeOnTheScreen();
  expect(screen.getByText('Every muscle twice a week on your 3 days')).toBeOnTheScreen();
  expect(await getActivePlan(app.db)).toBeNull();

  await fireEvent.press(screen.getByText('Looks good'));
  // Accepting it makes it the person's plan.
  expect((await getActivePlan(app.db))!.programId).toBe('full-body-starter');
  expect(app.pathname()).toBe('/onboarding/save');
  // An account is required here: Apple, with the consent box ticked.
  await fireEvent.press(screen.getByRole('button', { name: 'Continue with Apple' }));
  await waitFor(() => expect(app.pathname()).toBe('/onboarding/reminders'));
  await fireEvent.press(screen.getByText('Not now'));
  await waitFor(() => expect(app.pathname()).toBe('/today'));
  // Today opens on a new member's first day, and the phone remembers onboarding is done.
  expect(screen.getByText('Today, first day')).toBeOnTheScreen();
  expect(await getJson(app.db, FINISHED_KEY)).toBe(true);
  expect(router.canGoBack()).toBe(false);
  // Walks every step of the quiz: slow when the whole suite runs at once.
}, 15_000);

test('the plan goes back to the last question, or to the first to change answers', async () => {
  const app = await start();
  await answerEverything();
  await fireEvent.press(screen.getByText("I'm all good, nothing hurts"));
  await pressContinue();
  await screen.findByText('Your plan is ready!');

  // The build screen isn't shown again.
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Back' })));
  expect(app.pathname()).toBe('/onboarding/limits');

  await pressContinue();
  await screen.findByText('Your plan is ready!');
  await fireEvent.press(screen.getByText('Change my answers'));
  expect(app.pathname()).toBe('/onboarding/goal');
  // The answers are kept.
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/experience');
  // Walks every step of the quiz: slow when the whole suite runs at once.
}, 15_000);

test('skipping About you leaves food targets for later', async () => {
  await start('about');
  await fireEvent.press(screen.getByText('Skip'));
  await fireEvent.press(screen.getByText("I'm all good, nothing hurts"));
  await pressContinue();
  await screen.findByText('Your plan is ready!');
  expect(screen.getByText('Food targets')).toBeOnTheScreen();
  expect(screen.queryByText('calories a day')).toBeNull();
});

test('Apple on Save your plan signs in with consent and moves on', async () => {
  const app = await start('save', fakeNativeSignIn({ apple: tokenFor('ada@example.com', 'Ada') }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue with Apple' }));
  await waitFor(() => expect(app.pathname()).toBe('/onboarding/reminders'));
  expect(app.fake.users.get('ada@example.com')?.consent).toBe(1);
});

test('Save your plan and the sign-up form both ask for agreement to the terms', async () => {
  const agreement = "By continuing you agree to the Terms of Use and Muvlet's Privacy Policy.";
  await start('save');
  expect(await screen.findByText(agreement)).toBeOnTheScreen();
  await start('sign-up');
  expect(await screen.findByText(agreement)).toBeOnTheScreen();
});

test('Save your plan has no Later: an account is required', async () => {
  await start('save');
  expect(await screen.findByText('Save your plan')).toBeOnTheScreen();
  expect(screen.queryByText('Later')).toBeNull();
});

test('email sign-up checks the form, then the emailed code signs up and goes to Reminders', async () => {
  const app = await start('save');
  await fireEvent.press(screen.getByText('Continue with email'));
  expect(app.pathname()).toBe('/onboarding/sign-up');

  const create = () => screen.getByRole('button', { name: 'Create account' });
  await fireEvent.changeText(screen.getByLabelText('What should we call you?'), 'Arun');
  await fireEvent.changeText(screen.getByLabelText('Email'), 'arun@example');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'muvlet1');
  expect(screen.getByText('Too short. Use 8 or more characters.')).toBeOnTheScreen();
  expect(create()).toBeDisabled();
  // Tips are opt-in.
  expect(isChecked('Send me gentle tips and reminders from the crew')).toBe(false);

  await fireEvent.changeText(screen.getByLabelText('Password'), 'muvlet12');
  expect(screen.getByText('Good password.')).toBeOnTheScreen();
  expect(create()).toBeDisabled();

  await fireEvent.changeText(screen.getByLabelText('Email'), 'arun@example.com');
  expect(create()).toBeEnabled();
  await fireEvent.press(create());
  await waitFor(() => expect(app.pathname()).toBe('/onboarding/verify'));

  await fireEvent.changeText(screen.getByLabelText('8-digit code'), app.fake.codes.get('arun@example.com')!);
  await waitFor(() => expect(app.pathname()).toBe('/onboarding/reminders'));
  // The consent ticked on Save your plan is on the new account.
  expect(app.fake.users.get('arun@example.com')).toMatchObject({ name: 'Arun', consent: 1 });
});

test('the first name is optional', async () => {
  await start('save');
  await fireEvent.press(screen.getByText('Continue with email'));
  await fireEvent.changeText(screen.getByLabelText('Email'), 'arun@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'muvlet12');
  expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled();
});

test('a double tap on Create account sends one code', async () => {
  const app = await start('save');
  await fireEvent.press(screen.getByText('Continue with email'));
  await fireEvent.changeText(screen.getByLabelText('Email'), 'arun@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'muvlet12');
  const create = screen.getByRole('button', { name: 'Create account' });
  const tap = { nativeEvent: {}, isDefaultPrevented: () => false, preventDefault() {}, stopPropagation() {} };
  await act(async () => {
    create.props.onClick(tap);
    create.props.onClick(tap);
  });
  expect(app.fake.calls.filter((call) => call === 'signUp')).toHaveLength(1);
});

test('an email that has an account says so and offers Sign in', async () => {
  const fake = fakeAuth();
  fake.addUser('arun@example.com', { password: 'muvlet12' });
  const app = await start('save', fakeNativeSignIn(), fake);
  await fireEvent.press(screen.getByText('Continue with email'));
  await fireEvent.changeText(screen.getByLabelText('Email'), 'arun@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'muvlet12');
  await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByText(ERROR_TEXT.email_taken)).toBeOnTheScreen();
  expect(app.pathname()).toBe('/onboarding/sign-up');
  await fireEvent.press(screen.getByRole('link', { name: 'Sign in' }));
  expect(app.pathname()).toBe('/sign-in');
});

test('turning on reminders asks the phone first', async () => {
  // Reminders comes after an account is made on Save your plan.
  const app = await start('reminders', fakeNativeSignIn(), signedIn());
  expect(screen.getByText('Full body A at 6 PM. Ready when you are.')).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Turn on reminders'));
  expect(mockRequestPermissions).toHaveBeenCalled();
  await waitFor(() => expect(app.pathname()).toBe('/today'));
});

test('with reminders off there is nothing to ask', async () => {
  // Reminders comes after an account is made on Save your plan.
  const app = await start('reminders', fakeNativeSignIn(), signedIn());
  mockRequestPermissions.mockClear();
  await fireEvent.press(screen.getByText('Off'));
  expect(screen.queryByText(/Ready when you are/)).toBeNull();

  await pressContinue();
  expect(mockRequestPermissions).not.toHaveBeenCalled();
  expect(app.pathname()).toBe('/today');
});

test('Back returns to the step before', async () => {
  const app = await start();
  await pressContinue();
  await fireEvent.press(screen.getByText('Get stronger'));
  await pressContinue();
  expect(app.pathname()).toBe('/onboarding/experience');

  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Back' })));
  expect(app.pathname()).toBe('/onboarding/goal');
});

/** Shows whether the saved answers count About you as answered. */
function DetailsProbe() {
  const { answers } = useNutritionSettings();
  return <Text>{answers?.aboutDone ? 'details saved' : 'no details yet'}</Text>;
}

test('answering About you saves the details as real, so Food can set targets', async () => {
  const db = await createTestDb();
  await migrate(db);
  await renderRouter(
    {
      _layout: () => (
        <AuthProvider client={fakeAuth().client} native={fakeNativeSignIn()} lastUser={memoryLastUser()}>
          <DbContext value={db}>
            <OnboardingFinishedProvider>
              <NutritionSettingsProvider>
                <DetailsProbe />
                <Stack screenOptions={{ headerShown: false }} />
              </NutritionSettingsProvider>
            </OnboardingFinishedProvider>
          </DbContext>
        </AuthProvider>
      ),
      'onboarding/_layout': OnboardingLayout,
      'onboarding/about': AboutStep,
      'onboarding/limits': LimitsStep,
    },
    { initialUrl: '/onboarding/about' },
  );
  await fireEvent.press(await screen.findByText('Female'));
  expect(screen.getByText('no details yet')).toBeOnTheScreen();
  await pickDetails();
  await pressContinue();
  expect(await screen.findByText('details saved')).toBeOnTheScreen();
});
