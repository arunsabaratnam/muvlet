import { act, fireEvent, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { withCommas } from '@/features/onboarding/plan';

import { getFoodsById } from '../foods/repo';
import { today } from '../log/dates';
import { getDay } from '../log/repo';
import { failing, foodDb, renderFood, shippedFoodsDb, uncappedText } from '../test-utils';

import { readyRecipe } from './recipe';
import RecipeScreen from './recipe-screen';
import { RECIPES } from './recipes';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const salmon = RECIPES.find((r) => r.id === 'salmon-rice-greens')!;
const targets = { calories: 2300, protein: 140 };

async function readySalmon() {
  const foods = await getFoodsById(shippedFoodsDb(), salmon.ingredients.map((i) => i.foodId));
  return readyRecipe(salmon, foods)!;
}

/** Two taps in the same moment, before the first has finished saving. */
async function doubleTap(button: ReturnType<typeof screen.getByRole>) {
  const tap = { nativeEvent: {}, isDefaultPrevented: () => false, preventDefault() {}, stopPropagation() {} };
  await act(async () => {
    button.props.onClick(tap);
    button.props.onClick(tap);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'salmon-rice-greens', slot: 'dinner' });
});

test('a recipe shows its numbers, ingredients and steps', async () => {
  const ready = await readySalmon();
  await renderFood(<RecipeScreen />, { foods: 'real', overrides: { targets } });
  expect(await screen.findByText('Salmon, rice & greens')).toBeOnTheScreen();
  expect(screen.getByText('25 min · Serves 1')).toBeOnTheScreen();
  expect(screen.getByText('Per serving')).toBeOnTheScreen();
  expect(screen.getByText(`${withCommas(Math.round(ready.totals.calories))} kcal`)).toBeOnTheScreen();
  expect(screen.getByText('Salmon fillet')).toBeOnTheScreen();
  expect(screen.getByText('150 g')).toBeOnTheScreen();
  // Each ingredient reads as one line to VoiceOver.
  expect(screen.getByLabelText('Salmon fillet, 150 g')).toBeOnTheScreen();
  expect(screen.getByText('Roast the salmon and broccoli at 220°C (425°F) for 12 min.')).toBeOnTheScreen();
  const left = withCommas(Math.round(2300 - ready.totals.calories));
  expect(screen.getByText(`Leaves ${left} kcal · ${Math.round(140 - ready.totals.protein)} g protein for today`)).toBeOnTheScreen();
});

test('Log for dinner logs it for dinner today, once, then goes back to Food', async () => {
  const ready = await readySalmon();
  const { db } = await renderFood(<RecipeScreen />, { foods: 'real' });
  await doubleTap(await screen.findByRole('button', { name: 'Log for dinner' }));
  const logged = await getDay(db, today());
  expect(logged).toHaveLength(1);
  expect(logged[0]).toMatchObject({ name: 'Salmon, rice & greens', slot: 'dinner', servings: null, portion: 1 });
  expect(logged[0].items.map((i) => [i.name, i.grams, i.amountLabel])).toEqual(
    ready.items.map((i) => [i.name, i.grams, i.amountLabel]),
  );
  expect(router.dismissTo).toHaveBeenCalledWith('/food');
});

test('the slot comes from the route', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'salmon-rice-greens', slot: 'lunch' });
  const { db } = await renderFood(<RecipeScreen />, { foods: 'real' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Log for lunch' }));
  expect((await getDay(db, today()))[0].slot).toBe('lunch');
});

test('a snack reads Log as a snack', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'apple-peanut-butter', slot: 'snack' });
  await renderFood(<RecipeScreen />, { foods: 'real' });
  expect(await screen.findByRole('button', { name: 'Log as a snack' })).toBeOnTheScreen();
});

test('Just meals shows no kcal', async () => {
  await renderFood(<RecipeScreen />, { foods: 'real', overrides: { targets, showFirst: 'meals' } });
  expect(await screen.findByText('Salmon, rice & greens')).toBeOnTheScreen();
  expect(screen.queryByText(/kcal/)).toBeNull();
});

test('an unknown recipe says so', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'nope', slot: 'dinner' });
  await renderFood(<RecipeScreen />, { foods: 'real' });
  expect(await screen.findByText("This recipe isn't here any more")).toBeOnTheScreen();
  expect(screen.getByLabelText('Back')).toBeOnTheScreen();
});

test('a failed log says so and stays', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderFood(<RecipeScreen />, { db: failing(await foodDb(), 'writes'), foods: 'real' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Log for dinner' }));
  expect(alert).toHaveBeenCalledWith("Couldn't save that", 'Nothing was logged. Check your phone has space, then try again.');
  expect(router.dismissTo).not.toHaveBeenCalled();
});

test('all of a recipe grows with the text size, but only so far', async () => {
  await renderFood(<RecipeScreen />, { foods: 'real', overrides: { targets } });
  await screen.findByText('Salmon, rice & greens');
  // Log for dinner is the app-wide button, sized for the whole app.
  expect(uncappedText()).toEqual([]);
});
