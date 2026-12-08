import { act, fireEvent, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { setJson } from '@/lib/db/kv';

import { getFoodsById } from '../foods/repo';
import { today } from '../log/dates';
import { getDay } from '../log/repo';
import { PREFS_KEY } from '../settings';
import { failing, foodDb, mealOn, quickItem, renderFood, shippedFoodsDb, uncappedText } from '../test-utils';

import IdeasScreen from './ideas-screen';
import { readyRecipe, type ReadyRecipe } from './recipe';
import { RECIPES } from './recipes';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const targets = { calories: 2300, protein: 140 };
const lunchSoFar = mealOn('Lunch', [quickItem('Bowl', 1210, 88)], { day: today() });

async function readyAll(): Promise<ReadyRecipe[]> {
  const foods = await getFoodsById(shippedFoodsDb(), RECIPES.flatMap((r) => r.ingredients.map((i) => i.foodId)));
  return RECIPES.map((r) => readyRecipe(r, foods)!);
}
// Labels read "{name}, {time and kcal}, {protein}"; names can hold commas themselves.
const rowNames = () =>
  screen.queryAllByTestId('idea-row').map((row) => row.props.accessibilityLabel.split(', ').slice(0, -2).join(', '));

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
  jest.mocked(useLocalSearchParams).mockReturnValue({ slot: 'dinner' });
});

test("Ideas lists the slot's recipes with what's left today", async () => {
  await renderFood(<IdeasScreen />, { foods: 'real', overrides: { targets }, seed: [lunchSoFar] });
  expect(await screen.findByText('1,090 kcal · 52 g protein left today')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Dinner' })).toBeSelected();
  const dinners = (await readyAll()).filter((r) => r.slots.includes('dinner')).map((r) => r.name);
  expect([...rowNames()].sort()).toEqual([...dinners].sort());
  await fireEvent.press(screen.getAllByTestId('idea-row')[0]);
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/food/recipe/[id]',
    params: { id: expect.any(String), slot: 'dinner' },
  });
});

test('turning the slot off shows every meal; High protein and Under 20 min narrow the list', async () => {
  const all = await readyAll();
  await renderFood(<IdeasScreen />, { foods: 'real', overrides: { targets } });
  await screen.findAllByTestId('idea-row');
  await fireEvent.press(screen.getByRole('button', { name: 'Dinner' }));
  expect(rowNames()).toHaveLength(all.length);
  await fireEvent.press(screen.getByRole('button', { name: 'High protein' }));
  expect([...rowNames()].sort()).toEqual(all.filter((r) => r.totals.protein >= 30).map((r) => r.name).sort());
  await fireEvent.press(screen.getByRole('button', { name: 'Under 20 min' }));
  expect([...rowNames()].sort()).toEqual(
    all.filter((r) => r.totals.protein >= 30 && r.minutes < 20).map((r) => r.name).sort(),
  );
});

test('the Vegetarian chip narrows the list, and hides for someone already vegetarian', async () => {
  const all = await readyAll();
  const veggie = (r: ReadyRecipe) => r.kind === 'vegetarian' || r.kind === 'vegan';
  await renderFood(<IdeasScreen />, { foods: 'real' });
  await screen.findAllByTestId('idea-row');
  await fireEvent.press(screen.getByRole('button', { name: 'Vegetarian' }));
  const dinners = all.filter((r) => r.slots.includes('dinner'));
  expect([...rowNames()].sort()).toEqual(dinners.filter(veggie).map((r) => r.name).sort());

  const db = await foodDb();
  await setJson(db, PREFS_KEY, { diet: ['Vegetarian'], avoid: [] });
  await renderFood(<IdeasScreen />, { db, foods: 'real' });
  await screen.findAllByTestId('idea-row');
  expect(screen.queryByRole('button', { name: 'Vegetarian' })).toBeNull();
  expect([...rowNames()].sort()).toEqual(dinners.filter(veggie).map((r) => r.name).sort());
});

test('with no ideas left by the filters it says so', async () => {
  const db = await foodDb();
  await setJson(db, PREFS_KEY, { diet: ['Vegan'], avoid: ['Soy', 'Gluten'] });
  await renderFood(<IdeasScreen />, { db, foods: 'real' });
  await fireEvent.press(await screen.findByRole('button', { name: 'High protein' }));
  expect(await screen.findByText('No ideas match these filters')).toBeOnTheScreen();
});

test('Quick protein + logs once, however fast it is tapped, then goes back to Food', async () => {
  const { db } = await renderFood(<IdeasScreen />, { foods: 'real', overrides: { targets } });
  const add = await screen.findByRole('button', { name: 'Add Greek yogurt' });
  expect(screen.getByText('Greek yogurt, 1 cup')).toBeOnTheScreen();
  await doubleTap(add);
  const logged = await getDay(db, today());
  expect(logged).toHaveLength(1);
  expect(logged[0]).toMatchObject({ name: 'Greek yogurt' });
  expect(logged[0].items[0]).toMatchObject({ grams: 245, amountLabel: '1 cup', foodId: '2705422' });
  expect(router.dismissTo).toHaveBeenCalledWith('/food');
});

test('Just meals shows no kcal', async () => {
  await renderFood(<IdeasScreen />, { foods: 'real', overrides: { targets, showFirst: 'meals' }, seed: [lunchSoFar] });
  expect(await screen.findByText('Quick protein')).toBeOnTheScreen();
  expect(screen.getAllByTestId('idea-row').length).toBeGreaterThan(0);
  expect(screen.queryByText(/kcal/)).toBeNull();
  expect(screen.queryAllByLabelText(/kcal/)).toHaveLength(0);
});

test('a failed log says so', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderFood(<IdeasScreen />, { db: failing(await foodDb(), 'writes'), foods: 'real' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Add Greek yogurt' }));
  expect(alert).toHaveBeenCalledWith("Couldn't save that", 'Nothing was logged. Check your phone has space, then try again.');
  expect(router.dismissTo).not.toHaveBeenCalled();
});

test("without the food database, Ideas says why it's empty", async () => {
  await renderFood(<IdeasScreen />, { foods: 'unavailable' });
  expect(await screen.findByText("Ideas need the food database, which didn't open.")).toBeOnTheScreen();
});

test('all of Ideas grows with the text size, but only so far', async () => {
  await renderFood(<IdeasScreen />, { foods: 'real', overrides: { targets }, seed: [lunchSoFar] });
  await screen.findAllByTestId('idea-row');
  expect(uncappedText()).toEqual([]);
});

test('a recipe for another meal opens for a meal it suits', async () => {
  await renderFood(<IdeasScreen />, { foods: 'real' });
  await screen.findAllByTestId('idea-row');
  // The Dinner chip off shows every meal; oats are breakfast only.
  await fireEvent.press(screen.getByRole('button', { name: 'Dinner' }));
  await fireEvent.press(screen.getByLabelText(/^Oats, banana & peanut butter,/));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/food/recipe/[id]',
    params: { id: 'oats-banana-peanut-butter', slot: 'breakfast' },
  });
});

test('under 18, Ideas shows no kcal', async () => {
  await renderFood(<IdeasScreen />, { foods: 'real', answers: { goal: 'Get stronger', age: 16 } });
  expect(await screen.findByText('Quick protein')).toBeOnTheScreen();
  expect(screen.queryByText(/kcal/)).toBeNull();
});
