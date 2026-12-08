import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';

import { setJson } from '@/lib/db/kv';

import { getFoodsById } from '../foods/repo';
import FoodHome from '../home/food-home';
import { today } from '../log/dates';
import { PREFS_KEY, type Prefs } from '../settings';
import { foodDb, mealOn, quickItem, renderFood, shippedFoodsDb, uncappedText } from '../test-utils';

import { fitsPrefs, ideaSlot } from './pick';
import { readyRecipe, type ReadyRecipe } from './recipe';
import { RECIPES } from './recipes';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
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

const slot = ideaSlot(new Date());
const heading = slot === 'snack' ? 'Snack ideas' : `Ideas for ${slot}`;

async function readyAll(): Promise<ReadyRecipe[]> {
  const foods = await getFoodsById(shippedFoodsDb(), RECIPES.flatMap((r) => r.ingredients.map((i) => i.foodId)));
  return RECIPES.map((r) => readyRecipe(r, foods)!);
}

// Labels read "{name}, {time and kcal}, {protein}"; names can hold commas themselves.
const cardNames = () =>
  screen.getAllByTestId('idea-card').map((card) => card.props.accessibilityLabel.split(', ').slice(0, -2).join(', '));

beforeEach(() => jest.clearAllMocks());

test('Food shows two ideas for the next meal, and a card opens its recipe', async () => {
  await renderFood(<FoodHome />, { foods: 'real' });
  expect(await screen.findByText(heading)).toBeOnTheScreen();
  expect(screen.getAllByTestId('idea-card')).toHaveLength(2);
  await fireEvent.press(screen.getAllByTestId('idea-card')[0]);
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/food/recipe/[id]',
    params: { id: expect.any(String), slot },
  });
});

test('See all opens Ideas for that meal', async () => {
  await renderFood(<FoodHome />, { foods: 'real' });
  await fireEvent.press(await screen.findByText('See all'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/food/ideas', params: { slot } });
});

test('Just meals cards show minutes and veg, no kcal', async () => {
  await renderFood(<FoodHome />, { foods: 'real', overrides: { showFirst: 'meals' } });
  expect(await screen.findByText(heading)).toBeOnTheScreen();
  expect(screen.getAllByText(/^\d+ min/).length).toBeGreaterThan(0);
  expect(screen.queryByText(/kcal/)).toBeNull();
  for (const label of screen.getAllByTestId('idea-card').map((c) => c.props.accessibilityLabel)) {
    expect(label).not.toMatch(/kcal/);
  }
});

test('over for the day in calories mode there are no ideas', async () => {
  const loseFat = { foods: 'real' as const, answers: { goal: 'Lose some fat' as const }, overrides: { targets: { calories: 1850, protein: 120 } } };
  // Under the target, Lose some fat gets filling ideas that fit what's left.
  await renderFood(<FoodHome />, { ...loseFat, seed: [mealOn('Lunch', [quickItem('Soup', 900, 30)], { day: today() })] });
  expect(await screen.findByText(/^Filling/)).toBeOnTheScreen();
  expect(screen.getByText('under 950 kcal')).toBeOnTheScreen();

  await renderFood(<FoodHome />, {
    ...loseFat,
    seed: [mealOn('Big day', [quickItem('Pizza night', 2030, 97)], { day: today() })],
  });
  expect(await screen.findByText('Big day')).toBeOnTheScreen();
  expect(screen.queryByTestId('idea-card')).toBeNull();
  expect(screen.queryByText(/^Filling/)).toBeNull();
  // Quick protein and the other ideas are still a tap away.
  await fireEvent.press(screen.getByRole('button', { name: 'Ideas and quick protein' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/food/ideas', params: { slot } });
});

test('the ideas follow the clock while Food stays open', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 7, 8, 0));
  try {
    await renderFood(<FoodHome />, { foods: 'real' });
    expect(await screen.findByText('Ideas for breakfast')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(3 * 60 * 60 * 1000);
    });
    expect(await screen.findByText('Ideas for lunch')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('See all'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/food/ideas', params: { slot: 'lunch' } });
  } finally {
    jest.useRealTimers();
  }
});

test('a vegan who avoids soy sees only vegan, soy-free ideas', async () => {
  const prefs: Prefs = { diet: ['Vegan'], avoid: ['Soy'] };
  const db = await foodDb();
  await setJson(db, PREFS_KEY, prefs);
  await renderFood(<FoodHome />, { db, foods: 'real' });
  expect(await screen.findByText(heading)).toBeOnTheScreen();
  expect(screen.getByText('Vegan')).toBeOnTheScreen();
  const allowed = (await readyAll()).filter((r) => r.slots.includes(slot) && fitsPrefs(r, prefs)).map((r) => r.name);
  expect(cardNames().length).toBeGreaterThan(0);
  for (const name of cardNames()) expect(allowed).toContain(name);
});

test('no ideas on a past day', async () => {
  await renderFood(<FoodHome />, { foods: 'real' });
  expect(await screen.findByText(heading)).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Previous day'));
  expect(await screen.findByText('No meals this day')).toBeOnTheScreen();
  expect(screen.queryByTestId('idea-card')).toBeNull();
});

test("no ideas when the food database didn't open", async () => {
  await renderFood(<FoodHome />, { foods: 'unavailable' });
  expect(await screen.findByText('No meals yet today')).toBeOnTheScreen();
  expect(screen.queryByText('See all')).toBeNull();
});

test('ideas grow with the text size, but only so far, in every mode', async () => {
  for (const showFirst of ['meals', 'protein', 'calories'] as const) {
    await renderFood(<FoodHome />, { foods: 'real', overrides: { showFirst } });
    await screen.findAllByTestId('idea-card');
    expect(uncappedText()).toEqual([]);
  }
});

test('the ideas row only shows when Ideas has something to show', async () => {
  // The test foods hold none of the recipes' foods, so Ideas would be empty.
  await renderFood(<FoodHome />);
  expect(await screen.findByText('No meals yet today')).toBeOnTheScreen();
  expect(screen.queryByText('Ideas and quick protein')).toBeNull();
  expect(screen.queryByTestId('idea-card')).toBeNull();
});
