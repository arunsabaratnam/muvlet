import { fireEvent, screen } from '@testing-library/react-native';
import 'react-native-gesture-handler/jestSetup';

import { colors } from '@/constants/theme';

import { addDays, today } from '../log/dates';
import type { NewItem } from '../log/types';
import { mealOn, quickItem, renderFood } from '../test-utils';

import FoodHome from './food-home';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

const now = today();
const on = (day: string, name: string, items: NewItem[]) => mealOn(name, items, { day });

// Yogurt, chicken bowl and a protein bar: 1,210 kcal and 88 g protein.
const usualDay = [
  on(now, 'Yogurt', [quickItem('Yogurt', 390, 24)]),
  on(now, 'Chicken rice bowl', [quickItem('Bowl', 580, 44)]),
  on(now, 'Protein bar', [quickItem('Bar', 240, 20)]),
];

test('Get stronger leads with protein left', async () => {
  await renderFood(<FoodHome />, {
    answers: { goal: 'Get stronger' },
    overrides: { targets: { calories: 2300, protein: 140 } },
    seed: usualDay,
  });
  expect(await screen.findByText('52 g')).toBeOnTheScreen();
  expect(screen.getByText('protein left')).toBeOnTheScreen();
  expect(screen.getByText('88 eaten of 140 g')).toBeOnTheScreen();
  expect(screen.getByText('1,090 left')).toBeOnTheScreen();
  expect(screen.getByText('265 g left')).toBeOnTheScreen();
});

test('Lose some fat leads with calories left', async () => {
  await renderFood(<FoodHome />, {
    answers: { goal: 'Lose some fat' },
    overrides: { targets: { calories: 1850, protein: 120 } },
    seed: [on(now, 'Oats', [quickItem('Oats', 320, 14)]), on(now, 'Soup', [quickItem('Soup', 600, 45)])],
  });
  expect(await screen.findByText('930')).toBeOnTheScreen();
  expect(screen.getByText('kcal left')).toBeOnTheScreen();
  expect(screen.getByText('920 eaten of 1,850')).toBeOnTheScreen();
  expect(screen.getByText('61 g left')).toBeOnTheScreen();
  expect(screen.queryByText(/This week/)).toBeNull();
});

test('going over is calm: kcal over, and the week in one line', async () => {
  const pastWeek = [1, 2, 3, 4, 5, 6].map((n) =>
    on(addDays(now, -n), 'Usual day', [quickItem('Usual', 1750, 100)]),
  );
  await renderFood(<FoodHome />, {
    answers: { goal: 'Lose some fat' },
    overrides: { targets: { calories: 1850, protein: 120 } },
    seed: [...pastWeek, on(now, 'Big day', [quickItem('Pizza night', 2030, 97)])],
  });
  expect(await screen.findByText('180')).toBeOnTheScreen();
  const over = screen.getByText('kcal over');
  expect(over).not.toHaveStyle({ color: colors.danger });
  expect(screen.getByText('2,030 eaten of 1,850')).toBeOnTheScreen();
  expect(await screen.findByText('This week: 1,790 a day, under your 1,850')).toBeOnTheScreen();
});

test("a day logged only as photos doesn't pull the week line down", async () => {
  const pastWeek = [1, 2, 3, 4, 5].map((n) =>
    on(addDays(now, -n), 'Usual day', [quickItem('Usual', 1750, 100)]),
  );
  // A photo with no foods added says nothing about how much was eaten.
  const photoOnly = mealOn('Lunch photo', [], { day: addDays(now, -6), photoUri: 'lunch.jpg' });
  await renderFood(<FoodHome />, {
    answers: { goal: 'Lose some fat' },
    overrides: { targets: { calories: 1850, protein: 120 } },
    seed: [...pastWeek, photoOnly, on(now, 'Big day', [quickItem('Pizza night', 2030, 97)])],
  });
  expect(await screen.findByText('This week: 1,797 a day, under your 1,850')).toBeOnTheScreen();
});

test('Just meals counts meals, protein and fruit and veg, with calories one tap away', async () => {
  const fruity = { ...quickItem('Apple', 95, 0), fruitVegGrams: 240 };
  await renderFood(<FoodHome />, {
    answers: { goal: 'Feel fitter and healthier' },
    seed: [...usualDay, on(now, 'Apple', [fruity])],
  });
  expect(await screen.findByText('4 meals today')).toBeOnTheScreen();
  expect(screen.getByText('88 g')).toBeOnTheScreen();
  expect(screen.getByText('3 of 5 fruit & veg')).toBeOnTheScreen();
  expect(screen.queryByText(/kcal/)).toBeNull();
  await fireEvent.press(screen.getByText('See calories'));
  expect(screen.getByText('1,305 kcal today')).toBeOnTheScreen();
});

test('a teen never gets See calories', async () => {
  await renderFood(<FoodHome />, { answers: { goal: 'Lose some fat', age: 16 }, seed: usualDay });
  expect(await screen.findByText('3 meals today')).toBeOnTheScreen();
  expect(screen.queryByText('See calories')).toBeNull();
  expect(screen.queryByText(/kcal/)).toBeNull();
});

test('no details means eaten totals instead of targets, once someone picks protein first', async () => {
  // Skipping About you starts in Just meals (the age is unknown); Goal & diet can change that.
  await renderFood(<FoodHome />, {
    answers: { goal: 'Get stronger', skippedAbout: true },
    overrides: { showFirst: 'protein' },
    seed: usualDay,
  });
  expect(await screen.findByText('1,210')).toBeOnTheScreen();
  expect(screen.getByText('kcal eaten')).toBeOnTheScreen();
  expect(screen.getByText('88 g')).toBeOnTheScreen();
  expect(screen.queryByText(/left/)).toBeNull();
});
