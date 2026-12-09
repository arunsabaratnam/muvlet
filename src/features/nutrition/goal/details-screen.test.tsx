import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { loadAnswers } from '@/features/onboarding/saved-answers';
import { WHEEL_ROW } from '@/features/onboarding/wheel-sheet';
import { getJson } from '@/lib/db/kv';

import { deriveSettings, OVERRIDES_KEY, type Overrides } from '../settings';
import { failing, foodDb, readsFailUntilRecovered, renderFood, tryToLeave, uncappedText } from '../test-utils';

import DetailsScreen from './details-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useNavigation: () => jest.requireActual<typeof import('../test-utils')>('../test-utils').testNavigation,
  useNavigationContainerRef: () => jest.requireActual<typeof import('../test-utils')>('../test-utils').testNavigation,
}));
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (prevent: boolean, callback: (options: unknown) => void) =>
    jest.requireActual<typeof import('../test-utils')>('../test-utils').usePreventRemoveStandIn(prevent, callback),
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

// Someone who skipped About you in onboarding.
const skipped = { goal: 'Get stronger' as const, sex: null, aboutDone: false, skippedAbout: true };

async function savedSettings(db: Awaited<ReturnType<typeof foodDb>>) {
  const overrides = (await getJson<Overrides>(db, OVERRIDES_KEY)) ?? {};
  return deriveSettings(await loadAnswers(db), overrides);
}

beforeEach(() => jest.clearAllMocks());

/** Opens the age wheel and closes it on the age shown: that counts as choosing it. */
async function chooseAge() {
  await fireEvent.press(screen.getByRole('button', { name: 'Age, not chosen' }));
  await fireEvent.press(screen.getByText('Done'));
}

test('Save stays off until Male or Female and an age are chosen', async () => {
  await renderFood(<DetailsScreen />, { answers: skipped });
  expect(await screen.findByText('Your details')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Female' }));
  // A teen who left the starting age would get an adult's calorie target, so it must be chosen.
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await chooseAge();
  expect(screen.getByRole('button', { name: 'Age, 28' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
});

test('saving details gives an adult their targets', async () => {
  const { db } = await renderFood(<DetailsScreen />, { answers: skipped });
  expect((await savedSettings(db)).targets).toBeNull();
  await fireEvent.press(await screen.findByRole('button', { name: 'Male' }));
  await chooseAge();
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(router.back).toHaveBeenCalled();
  const settings = await savedSettings(db);
  expect(settings.hasDetails).toBe(true);
  expect(settings.mode).toBe('protein');
  expect(settings.targets?.calories).toBeGreaterThan(0);
  expect(settings.targets?.protein).toBeGreaterThan(0);
  expect(await loadAnswers(db)).toMatchObject({ sex: 'Male', aboutDone: true, skippedAbout: false });
});

test('details saved at 16 keep Just meals and no calorie target', async () => {
  const { db } = await renderFood(<DetailsScreen />, { answers: skipped });
  await fireEvent.press(await screen.findByRole('button', { name: 'Male' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Age, not chosen' }));
  // The wheel's rows run from 14, so the 2nd row is 16.
  await fireEvent(screen.getByTestId('wheel'), 'momentumScrollEnd', {
    nativeEvent: { contentOffset: { y: WHEEL_ROW * 2 } },
  });
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByRole('button', { name: 'Age, 16' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  const settings = await savedSettings(db);
  expect(settings.isMinor).toBe(true);
  expect(settings.mode).toBe('meals');
  expect(settings.targets?.calories).toBeNull();
});

test('height can be picked in centimetres', async () => {
  await renderFood(<DetailsScreen />, { answers: skipped });
  await fireEvent.press(await screen.findByRole('button', { name: 'Height, 5′ 9″' }));
  expect(screen.getByText('Your height')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'cm' }));
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByRole('button', { name: 'Height, 175 cm' })).toBeOnTheScreen();
});

test('a failed save says so and stays', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderFood(<DetailsScreen />, { db: failing(await foodDb({ answers: skipped }), 'writes') });
  await fireEvent.press(await screen.findByRole('button', { name: 'Male' }));
  await chooseAge();
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(alert).toHaveBeenCalledWith("Couldn't save that", 'Check your phone has space, then try again.');
  expect(router.back).not.toHaveBeenCalled();
});

test('all of Your details grows with the text size, but only so far', async () => {
  await renderFood(<DetailsScreen />, { answers: skipped });
  await screen.findByText('Your details');
  // Save is the app-wide button, sized for the whole app.
  expect(uncappedText()).toEqual([]);
});

test('details saved after a failed startup read keep the goal and the rest of onboarding', async () => {
  const db = await foodDb({ answers: { ...skipped, goal: 'Lose some fat', days: [0, 2, 4, 6] } });
  const { db: flaky, recover } = readsFailUntilRecovered(db);
  await renderFood(<DetailsScreen />, { db: flaky });
  await fireEvent.press(await screen.findByRole('button', { name: 'Male' }));
  await chooseAge();
  recover();
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(router.back).toHaveBeenCalled();
  expect(await loadAnswers(db)).toMatchObject({
    goal: 'Lose some fat',
    days: [0, 2, 4, 6],
    sex: 'Male',
    aboutDone: true,
    skippedAbout: false,
  });
});

test("the wheel sheet's text grows only so far too", async () => {
  await renderFood(<DetailsScreen />, { answers: skipped });
  await fireEvent.press(await screen.findByRole('button', { name: 'Height, 5′ 9″' }));
  expect(screen.getByText('Your height')).toBeOnTheScreen();
  // The wheel fills in the rest of its rows on the next frame.
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  expect(uncappedText()).toEqual([]);
});

describe('leaving with changes', () => {
  let alert: jest.SpyInstance;
  beforeEach(() => (alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})));
  afterEach(() => alert.mockRestore());

  test('opened and left untouched, it asks nothing', async () => {
    await renderFood(<DetailsScreen />, { answers: skipped });
    await screen.findByText('Save');
    expect(await tryToLeave()).toBe(false);
  });

  test('with a detail picked, it asks before discarding it', async () => {
    await renderFood(<DetailsScreen />, { answers: skipped });
    await fireEvent.press(await screen.findByText('Female'));
    expect(await tryToLeave()).toBe(true);
    expect(alert).toHaveBeenCalledWith('Discard changes?', expect.any(String), expect.any(Array));
  });

  test('after a save that worked, it leaves without asking', async () => {
    await renderFood(<DetailsScreen />, { answers: skipped });
    await fireEvent.press(await screen.findByText('Male'));
    await chooseAge();
    await fireEvent.press(screen.getByText('Save'));
    // Saved, nothing's left to lose: leaving goes ahead without asking.
    expect(await tryToLeave()).toBe(false);
    expect(alert).not.toHaveBeenCalled();
  });
});
