import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { withCommas } from '@/features/onboarding/plan';
import { loadAnswers } from '@/features/onboarding/saved-answers';
import { getJson } from '@/lib/db/kv';

import { deriveSettings, OVERRIDES_KEY, PREFS_KEY, type Overrides } from '../settings';
import { failing, foodDb, renderFood, tryToLeave, uncappedText } from '../test-utils';

import GoalScreen from './goal-screen';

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

const targets = { calories: 2300, protein: 140 };
const ANSWERS = { ...DEFAULT_ANSWERS, sex: 'Male' as const, aboutDone: true };

/** The plan's calories for a goal, as Goal & diet should show them. */
function planCalories(goal: 'Get stronger' | 'Lose some fat') {
  return withCommas(deriveSettings({ ...ANSWERS, goal }, {}).targets!.calories!);
}

/** The settings the saved data now gives. */
async function savedSettings(db: Awaited<ReturnType<typeof foodDb>>) {
  const overrides = (await getJson<Overrides>(db, OVERRIDES_KEY)) ?? {};
  return deriveSettings(await loadAnswers(db), overrides);
}

beforeEach(() => jest.clearAllMocks());

test('opens on the saved goal, mode and targets', async () => {
  await renderFood(<GoalScreen />, { overrides: { targets } });
  expect(await screen.findByRole('radio', { name: 'Get stronger' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Lose some fat' })).not.toBeChecked();
  expect(screen.getByRole('button', { name: 'Protein' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Calories' })).not.toBeSelected();
  expect(screen.getByLabelText('Calories, 2,300 kcal')).toBeOnTheScreen();
  expect(screen.getByLabelText('Protein, 140 grams')).toBeOnTheScreen();
  expect(screen.getByLabelText('Carbs, 265 grams')).toBeOnTheScreen();
  expect(screen.getByLabelText('Fat, 75 grams')).toBeOnTheScreen();
  // The saved targets were typed in, so they can go back to the plan's.
  expect(screen.getByText('Reset to suggested')).toBeOnTheScreen();
});

test('Lose some fat moves Show first to Calories and lowers calories', async () => {
  await renderFood(<GoalScreen />);
  expect(await screen.findByLabelText(`Calories, ${planCalories('Get stronger')} kcal`)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('radio', { name: 'Lose some fat' }));
  expect(screen.getByRole('radio', { name: 'Lose some fat' })).toBeChecked();
  expect(screen.getByRole('button', { name: 'Calories' })).toBeSelected();
  expect(screen.getByLabelText(`Calories, ${planCalories('Lose some fat')} kcal`)).toBeOnTheScreen();
});

test('a Show first picked by hand stays when the goal changes', async () => {
  await renderFood(<GoalScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Just meals' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Lose some fat' }));
  expect(screen.getByRole('button', { name: 'Just meals' })).toBeSelected();
});

test("a typed target stays when the goal changes, and Reset to suggested brings the plan's back", async () => {
  const { db } = await renderFood(<GoalScreen />);
  await fireEvent.press(await screen.findByLabelText(`Calories, ${planCalories('Get stronger')} kcal`));
  expect(screen.queryByText('Reset to suggested')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Calories'), '2,400');
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByLabelText('Calories, 2,400 kcal')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('radio', { name: 'Lose some fat' }));
  expect(screen.getByLabelText('Calories, 2,400 kcal')).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Reset to suggested'));
  expect(screen.getByLabelText(`Calories, ${planCalories('Lose some fat')} kcal`)).toBeOnTheScreen();
  expect(screen.queryByText('Reset to suggested')).toBeNull();

  await fireEvent.press(screen.getByLabelText(`Calories, ${planCalories('Lose some fat')} kcal`));
  await fireEvent.changeText(screen.getByLabelText('Calories'), '2400');
  await fireEvent.press(screen.getByText('Done'));
  await fireEvent.press(screen.getByText('Save'));
  expect(router.back).toHaveBeenCalled();
  expect(await getJson(db, OVERRIDES_KEY)).toEqual({ targets: { calories: 2400 } });
  expect((await savedSettings(db)).targets?.calories).toBe(2400);
  expect((await loadAnswers(db))?.goal).toBe('Lose some fat');
});

test('1,200 sets calories; 500 keeps Done off', async () => {
  await renderFood(<GoalScreen />, { overrides: { targets } });
  await fireEvent.press(await screen.findByLabelText('Calories, 2,300 kcal'));
  await fireEvent.changeText(screen.getByLabelText('Calories'), '500');
  expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Calories'), '1,200');
  expect(screen.getByRole('button', { name: 'Done' })).toBeEnabled();
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByLabelText('Calories, 1,200 kcal')).toBeOnTheScreen();
});

test("a target's sheet starts empty, showing the current number, so typing replaces it", async () => {
  await renderFood(<GoalScreen />, { overrides: { targets } });
  await fireEvent.press(await screen.findByLabelText('Calories, 2,300 kcal'));
  const field = screen.getByLabelText('Calories');
  expect(field).toHaveDisplayValue('');
  expect(field).toHaveProp('placeholder', '2300');
  expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
  await fireEvent.changeText(field, '2400');
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByLabelText('Calories, 2,400 kcal')).toBeOnTheScreen();
});

test('Just meals shows only the protein target and no kcal', async () => {
  await renderFood(<GoalScreen />, { overrides: { targets, showFirst: 'meals' } });
  expect(await screen.findByLabelText('Protein, 140 grams')).toBeOnTheScreen();
  expect(screen.queryByLabelText(/^Calories, /)).toBeNull();
  expect(screen.queryByLabelText(/^Carbs, /)).toBeNull();
  expect(screen.queryByText(/kcal/)).toBeNull();
  // Choosing to see protein first brings the other targets back.
  await fireEvent.press(screen.getByRole('button', { name: 'Protein' }));
  expect(screen.getByLabelText('Calories, 2,300 kcal')).toBeOnTheScreen();
});

test('a 16-year-old sees no Show first and no targets, and Lose some fat saves no calorie target', async () => {
  const { db } = await renderFood(<GoalScreen />, { answers: { goal: 'Get stronger', age: 16 } });
  expect(await screen.findByRole('radio', { name: 'Get stronger' })).toBeChecked();
  expect(screen.queryByText('Show first')).toBeNull();
  expect(screen.queryByText('Daily targets')).toBeNull();
  expect(screen.queryByText('Calories')).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Lose some fat' }));
  await fireEvent.press(screen.getByText('Save'));
  expect(router.back).toHaveBeenCalled();
  const settings = await savedSettings(db);
  expect(settings.goal).toBe('Lose some fat');
  expect(settings.mode).toBe('meals');
  expect(settings.targets?.calories).toBeNull();
});

test('diet and avoid chips turn on and off and are saved', async () => {
  const { db } = await renderFood(<GoalScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Vegan' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Nuts' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Soy' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Soy' }));
  expect(screen.getByRole('button', { name: 'Vegan' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Soy' })).not.toBeSelected();
  await fireEvent.press(screen.getByText('Save'));
  expect(await getJson(db, PREFS_KEY)).toEqual({ diet: ['Vegan'], avoid: ['Nuts'] });
});

test('Back without Save changes nothing', async () => {
  const { db } = await renderFood(<GoalScreen />);
  await fireEvent.press(await screen.findByRole('radio', { name: 'Lose some fat' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Vegan' }));
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(router.back).toHaveBeenCalled();
  expect((await loadAnswers(db))?.goal).toBe('Get stronger');
  expect(await getJson(db, OVERRIDES_KEY)).toBeNull();
  expect(await getJson(db, PREFS_KEY)).toBeNull();
});

test('a failed save says so and stays', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderFood(<GoalScreen />, { db: failing(await foodDb(), 'writes') });
  await fireEvent.press(await screen.findByRole('radio', { name: 'Lose some fat' }));
  await fireEvent.press(screen.getByText('Save'));
  expect(alert).toHaveBeenCalledWith("Couldn't save that", 'Check your phone has space, then try again.');
  expect(router.back).not.toHaveBeenCalled();
  expect(screen.getByRole('radio', { name: 'Lose some fat' })).toBeChecked();
});

test('without height, weight and age, Daily targets offers to add them', async () => {
  await renderFood(<GoalScreen />, {
    answers: { goal: 'Get stronger', sex: null, aboutDone: false, skippedAbout: true },
  });
  expect(await screen.findByText('Want daily targets?')).toBeOnTheScreen();
  expect(screen.getByText('Daily targets')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Calories' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Add your details' }));
  expect(router.push).toHaveBeenCalledWith('/food/details');
});

test('all of Goal & diet grows with the text size, but only so far', async () => {
  await renderFood(<GoalScreen />, { overrides: { targets } });
  await screen.findByText('Goal & diet');
  // Save is the app-wide button, sized for the whole app.
  expect(uncappedText()).toEqual([]);
});

describe('leaving with changes', () => {
  let alert: jest.SpyInstance;
  beforeEach(() => (alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})));
  afterEach(() => alert.mockRestore());

  test('opened and left untouched, it asks nothing', async () => {
    await renderFood(<GoalScreen />, { overrides: { targets } });
    await screen.findByRole('radio', { name: 'Get stronger' });
    expect(await tryToLeave()).toBe(false);
    expect(alert).not.toHaveBeenCalled();
  });

  test('a chip turned on and off again is no change', async () => {
    await renderFood(<GoalScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Vegan' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Vegan' }));
    expect(await tryToLeave()).toBe(false);
  });

  test('with a change, it asks before discarding it', async () => {
    await renderFood(<GoalScreen />);
    await fireEvent.press(await screen.findByRole('radio', { name: 'Lose some fat' }));
    expect(await tryToLeave()).toBe(true);
    expect(alert).toHaveBeenCalledWith('Discard changes?', expect.any(String), expect.any(Array));
  });

  test('after a save that worked, it leaves without asking', async () => {
    await renderFood(<GoalScreen />);
    await fireEvent.press(await screen.findByRole('radio', { name: 'Lose some fat' }));
    await fireEvent.press(screen.getByText('Save'));
    expect(router.back).toHaveBeenCalled();
    // Saved, nothing's left to lose: leaving goes ahead without asking.
    expect(await tryToLeave()).toBe(false);
    expect(alert).not.toHaveBeenCalled();
  });
});
