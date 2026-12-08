import { fireEvent, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';
import { Text } from 'react-native';

import { addDays, slotFor, SLOT_LABELS, today } from '../log/dates';
import { getDay, getEntry } from '../log/repo';
import { useMealDraft } from '../photos/meal-draft';
import { foodDb, mealOn, quickItem, renderFood, uncappedText } from '../test-utils';

import FoodDetailScreen from './food-detail-screen';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    dismiss: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: jest.fn(() => ({})),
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

/** Shows what the photo meal's draft holds. */
function DraftProbe() {
  const { items } = useMealDraft();
  return <Text>{items.length ? `draft: ${items.map((i) => i.name).join(', ')}` : 'draft: empty'}</Text>;
}

const addLabel = () => `Add to ${SLOT_LABELS[slotFor(new Date())].toLowerCase()}`;
const open = (params: Record<string, string>) =>
  jest.mocked(useLocalSearchParams).mockReturnValue(params);

beforeEach(() => {
  jest.mocked(router.dismissTo).mockClear();
  open({ id: '1004' });
});

test('opens on the usual amount with its nutrition', async () => {
  await renderFood(<FoodDetailScreen />);
  expect(await screen.findByText('Banana')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '1 banana, 126 grams' })).toBeSelected();
  expect(screen.getByText('122 kcal')).toBeOnTheScreen();
  expect(screen.getByText('0.9 g')).toBeOnTheScreen();
  expect(screen.getByText('29 g')).toBeOnTheScreen();
  expect(screen.getByText('0.4 g')).toBeOnTheScreen();
});

test('½ halves the numbers', async () => {
  await renderFood(<FoodDetailScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: '½ banana, 63 grams' }));
  expect(screen.getByText('61 kcal')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '½ banana, 63 grams' })).toBeSelected();
});

test('cups get a hand-size comparison', async () => {
  open({ id: '1009' });
  await renderFood(<FoodDetailScreen />);
  expect(await screen.findByText('1 cup · about the size of your fist')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '½ cup, 114 grams' }));
  expect(screen.getByText('½ cup · about a cupped hand')).toBeOnTheScreen();
});

test('Other amount sets grams', async () => {
  await renderFood(<FoodDetailScreen />);
  await fireEvent.press(await screen.findByText('Other amount'));
  await fireEvent.changeText(screen.getByLabelText('Grams'), '200');
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByText('194 kcal')).toBeOnTheScreen();
  expect(screen.getByText('200 g')).toBeOnTheScreen();
});

test('opens at the amount passed in, picking its tile when it matches one', async () => {
  open({ id: '1004', grams: '63' });
  await renderFood(<FoodDetailScreen />);
  expect(await screen.findByRole('button', { name: '½ banana, 63 grams' })).toBeSelected();
});

test('Add logs one item with its nutrient snapshot and fruit & veg grams, then closes to Food', async () => {
  const { db } = await renderFood(<FoodDetailScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: addLabel() }));
  const [entry] = await getDay(db, today());
  expect(entry.name).toBe('Banana');
  expect(entry.items).toHaveLength(1);
  expect(entry.items[0]).toMatchObject({
    foodId: '1004',
    grams: 126,
    amountLabel: '1 banana',
    fruitVegGrams: 126,
    per100g: { calories: 97, protein: 0.7, carbs: 22.7, fat: 0.3 },
  });
  expect(entry.items[0].nutrients.calories).toBeCloseTo(122.22);
  expect(router.dismissTo).toHaveBeenCalledWith('/food');
});

test('it logs to the day passed in', async () => {
  const yesterday = addDays(today(), -1);
  open({ id: '1004', day: yesterday });
  const { db } = await renderFood(<FoodDetailScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: addLabel() }));
  expect((await getDay(db, yesterday)).map((e) => e.name)).toEqual(['Banana']);
});

test("the line above Add shows what's left for today", async () => {
  await renderFood(<FoodDetailScreen />, {
    overrides: { targets: { calories: 2000, protein: 140 } },
    seed: [mealOn('Lunch', [quickItem('Bowl', 910, 88)], { day: today() })],
  });
  expect(await screen.findByText('Leaves 968 kcal · 51 g protein for today')).toBeOnTheScreen();
});

test('Just meals shows no calories', async () => {
  await renderFood(<FoodDetailScreen />, { overrides: { showFirst: 'meals' } });
  expect(await screen.findByText('Banana')).toBeOnTheScreen();
  expect(screen.queryByText(/kcal/)).toBeNull();
});

test('adding to a meal puts the food in it and goes back to that meal', async () => {
  const db = await foodDb({ seed: [mealOn('Lunch bowl', [quickItem('Bowl', 500, 30)], { day: today() })] });
  const [meal] = await getDay(db, today());
  open({ id: '1004', addTo: meal.id });
  await renderFood(<FoodDetailScreen />, { db });
  await fireEvent.press(await screen.findByRole('button', { name: 'Add to Lunch bowl' }));
  expect((await getEntry(db, meal.id))?.items.map((i) => i.name)).toEqual(['Bowl', 'Banana']);
  expect(router.dismissTo).toHaveBeenCalledWith({ pathname: '/food/meal/[id]', params: { id: meal.id } });
});

test('an unknown food says so', async () => {
  open({ id: 'nope' });
  await renderFood(<FoodDetailScreen />);
  expect(await screen.findByText("This food isn't in the database")).toBeOnTheScreen();
  expect(screen.getByLabelText('Back')).toBeOnTheScreen();
});

test("a food page whose database didn't open says it can't look the food up", async () => {
  open({ id: '1004' });
  await renderFood(<FoodDetailScreen />, { foods: 'unavailable' });
  expect(await screen.findByText("This food can't be looked up right now")).toBeOnTheScreen();
  expect(screen.queryByText("This food isn't in the database")).toBeNull();
});

test('the food page grows with the text size, but only so far', async () => {
  await renderFood(<FoodDetailScreen />);
  await screen.findByText('Banana');
  expect(uncappedText()).toEqual([]);
});

test('adding to the photo meal puts the food in it and goes back to it', async () => {
  open({ id: '1004', addTo: 'draft' });
  await renderFood(
    <>
      <FoodDetailScreen />
      <DraftProbe />
    </>,
  );
  await fireEvent.press(await screen.findByRole('button', { name: 'Add to meal' }));
  expect(screen.getByText('draft: Banana')).toBeOnTheScreen();
  expect(router.dismiss).toHaveBeenCalledWith(2);
});
