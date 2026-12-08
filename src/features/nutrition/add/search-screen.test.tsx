import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';
import { Text } from 'react-native';

import { addDays, today } from '../log/dates';
import { getDay, getEntry } from '../log/repo';
import { saveCustomFood } from '../custom/custom-foods';
import { saveSavedMeal } from '../meals/saved-meals';
import { useMealDraft } from '../photos/meal-draft';
import { pickPhoto } from '../photos/photos';
import { foodDb, mealOn, quickItem, renderFood, slowReads, uncappedText } from '../test-utils';

import SearchScreen from './search-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({})),
  useNavigation: jest.fn(() => ({
    addListener: (event: string, listener: () => void) => {
      mockListeners[event] = listener;
      return () => delete mockListeners[event];
    },
  })),
}));

const mockListeners: Record<string, () => void> = {};

jest.mock('../photos/photos', () => ({ ...jest.requireActual('../photos/photos'), pickPhoto: jest.fn() }));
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

const yesterday = addDays(today(), -1);
const seed = [
  mealOn('Oats & berries', [quickItem('Oats', 320, 14)], { day: yesterday, slot: 'breakfast' }),
  mealOn('Lentil soup', [quickItem('Soup', 430, 22)], { day: yesterday }),
];

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  jest.mocked(router.push).mockClear();
  jest.mocked(router.back).mockClear();
});

test('recent meals re-log to today with one tap', async () => {
  const { db } = await renderFood(<SearchScreen />, { seed });
  await fireEvent.press(await screen.findByLabelText('Add Oats & berries'));
  const [entry] = await getDay(db, today());
  expect(entry.name).toBe('Oats & berries');
  expect(entry.items[0].nutrients.calories).toBe(320);
  expect(router.back).toHaveBeenCalled();
});

test('typing filters recent meals', async () => {
  await renderFood(<SearchScreen />, { seed });
  await fireEvent.changeText(await screen.findByLabelText('Search foods'), 'soup');
  await waitFor(() => expect(screen.queryByText('Oats & berries')).toBeNull());
  expect(screen.getByText('Lentil soup')).toBeOnTheScreen();
});

test('typing keeps Recent up, with its + off, until the results arrive', async () => {
  await renderFood(<SearchScreen />, { seed });
  await fireEvent.changeText(await screen.findByLabelText('Search foods'), 'soup');
  // Nothing has answered for "soup" yet: the list doesn't empty, but it can't be logged from.
  expect(screen.getByText('Oats & berries')).toBeOnTheScreen();
  expect(screen.getByLabelText('Add Oats & berries')).toBeDisabled();
  await waitFor(() => expect(screen.queryByText('Oats & berries')).toBeNull());
  expect(screen.getByLabelText('Add Lentil soup')).toBeEnabled();
});

test('clearing the box brings Recent back at once', async () => {
  await renderFood(<SearchScreen />, { seed });
  await fireEvent.changeText(await screen.findByLabelText('Search foods'), 'soup');
  await waitFor(() => expect(screen.queryByText('Oats & berries')).toBeNull());
  await fireEvent.changeText(screen.getByLabelText('Search foods'), '');
  expect(screen.getByText('Oats & berries')).toBeOnTheScreen();
  expect(screen.getByLabelText('Add Oats & berries')).toBeEnabled();
});

test("a food database that won't open doesn't leave the old list up", async () => {
  await renderFood(<SearchScreen />, { seed, foods: 'unavailable' });
  await fireEvent.changeText(await screen.findByLabelText('Search foods'), 'soup');
  await waitFor(() => expect(screen.queryByText('Oats & berries')).toBeNull());
  expect(screen.getByText("Food search isn't available right now")).toBeOnTheScreen();
});

test('Quick add carries what you typed', async () => {
  await renderFood(<SearchScreen />);
  await fireEvent.changeText(await screen.findByLabelText('Search foods'), 'pad thai');
  await fireEvent.press(screen.getByText('Quick add calories'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/log/quick-add',
    params: { name: 'pad thai' },
  });
});

test('Just meals says Quick add, not Quick add calories', async () => {
  await renderFood(<SearchScreen />, { overrides: { showFirst: 'meals' } });
  expect(await screen.findByText('Quick add')).toBeOnTheScreen();
  expect(screen.queryByText('Quick add calories')).toBeNull();
});

test('re-logging while looking at yesterday logs it to yesterday', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ day: yesterday });
  const { db } = await renderFood(<SearchScreen />, { seed });
  await fireEvent.press(await screen.findByLabelText('Add Lentil soup'));
  expect((await getDay(db, yesterday)).map((e) => e.name)).toContain('Lentil soup');
  expect(await getDay(db, today())).toHaveLength(0);
  jest.mocked(useLocalSearchParams).mockReturnValue({});
});

test('Search grows with the text size, but only so far', async () => {
  await renderFood(<SearchScreen />, { seed });
  await screen.findByText('Lentil soup');
  expect(uncappedText()).toEqual([]);
});

const type = async (text: string) =>
  fireEvent.changeText(await screen.findByLabelText('Search foods'), text);

test('typing shows foods with their usual amount and calories', async () => {
  await renderFood(<SearchScreen />);
  await type('banana');
  expect(await screen.findByText('1 banana · 122 kcal · 1 g protein')).toBeOnTheScreen();
  expect(screen.getByText('Banana')).toBeOnTheScreen();
});

test('Just meals shows protein, not calories', async () => {
  await renderFood(<SearchScreen />, { overrides: { showFirst: 'meals' } });
  await type('banana');
  expect(await screen.findByText('1 banana · 1 g protein')).toBeOnTheScreen();
  expect(screen.queryByText(/kcal/)).toBeNull();
});

test('+ on a food logs its usual amount on the day being looked at', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ day: yesterday });
  const { db } = await renderFood(<SearchScreen />);
  await type('banana');
  await fireEvent.press(await screen.findByLabelText('Add Banana'));
  const [entry] = await getDay(db, yesterday);
  expect(entry.name).toBe('Banana');
  expect(entry.items[0]).toMatchObject({ foodId: '1004', grams: 126, amountLabel: '1 banana', fruitVegGrams: 126 });
  expect(router.back).toHaveBeenCalled();
});

test('no match offers Quick add with the words typed', async () => {
  await renderFood(<SearchScreen />);
  await type('pad thai');
  expect(await screen.findByText('No match for “pad thai”')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Quick add “pad thai”'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log/quick-add', params: { name: 'pad thai' } });
});

test('tapping a food opens its page', async () => {
  await renderFood(<SearchScreen />);
  await type('banana');
  await fireEvent.press(await screen.findByText('Banana'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log/food/[id]', params: { id: '1004' } });
});

test('adding to a meal: + puts the food in that meal, with no Recent or Quick add', async () => {
  const db = await foodDb({ seed: [mealOn('Lunch bowl', [quickItem('Bowl', 500, 30)], { day: today() })] });
  const [meal] = await getDay(db, today());
  jest.mocked(useLocalSearchParams).mockReturnValue({ addTo: meal.id });
  await renderFood(<SearchScreen />, { db });
  await screen.findByLabelText('Search foods');
  expect(screen.queryByText('Quick add calories')).toBeNull();
  expect(screen.queryByText('Recent')).toBeNull();
  await type('banana');
  await fireEvent.press(await screen.findByLabelText('Add Banana'));
  expect((await getEntry(db, meal.id))?.items.map((i) => i.name)).toEqual(['Bowl', 'Banana']);
  expect(router.back).toHaveBeenCalled();
});

test('without the food database, Recent and Quick add still work', async () => {
  await renderFood(<SearchScreen />, { seed, foods: 'unavailable' });
  await type('soup');
  expect(screen.getByText('Lentil soup')).toBeOnTheScreen();
  expect(screen.getByText('Quick add calories')).toBeOnTheScreen();
  expect(screen.getByText("Food search isn't available right now")).toBeOnTheScreen();
});

test('a recent meal of one database food opens its page at the amount logged', async () => {
  const banana = { ...quickItem('Banana', 61, 0.4), foodId: '1004', grams: 63, amountLabel: '½ banana' };
  await renderFood(<SearchScreen />, { seed: [mealOn('Banana', [banana], { day: yesterday })] });
  await fireEvent.press(await screen.findByText('Banana'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/log/food/[id]',
    params: { id: '1004', grams: '63' },
  });
});

test('adding to a photo meal puts the food in its draft and goes back to it', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ addTo: 'draft' });
  await renderFood(
    <>
      <SearchScreen />
      <DraftProbe />
    </>,
  );
  await type('banana');
  await fireEvent.press(await screen.findByLabelText('Add Banana'));
  expect(screen.getByText('draft: Banana')).toBeOnTheScreen();
  expect(router.back).toHaveBeenCalled();
});

test('Snap it instead names the meal with the words typed', async () => {
  jest.mocked(pickPhoto).mockResolvedValue({ status: 'picked', name: 'p.jpg' });
  await renderFood(<SearchScreen />);
  await type('pad thai');
  await fireEvent.press(await screen.findByText('Snap it instead'));
  await fireEvent.press(screen.getByText('Choose from photos'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/log/photo-meal',
    params: { photo: 'p.jpg', name: 'pad thai' },
  });
});

test('Scan a label opens the photo sheet, and a picked photo opens the label', async () => {
  jest.mocked(pickPhoto).mockResolvedValue({ status: 'picked', name: 'l.jpg' });
  await renderFood(<SearchScreen />);
  await fireEvent.press(await screen.findByLabelText('Scan a label'));
  await fireEvent.press(screen.getByText('Choose from photos'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log/label', params: { photo: 'l.jpg' } });
});

const savedBar = {
  name: 'Peanut butter protein bar',
  servingLabel: '1 bar',
  servingGrams: 60,
  perServing: { calories: 240, protein: 20, carbs: 22, fat: 8 },
  photoUri: null,
};

test('saved foods show first under Your foods', async () => {
  const db = await foodDb();
  await saveCustomFood(db, savedBar);
  await renderFood(<SearchScreen />, { db });
  await type('bar');
  expect(await screen.findByText('Your foods')).toBeOnTheScreen();
  expect(screen.getByText('1 bar · 240 kcal · 20 g protein')).toBeOnTheScreen();
});

test('+ on a saved food logs one serving of it', async () => {
  const db = await foodDb();
  const saved = await saveCustomFood(db, savedBar);
  await renderFood(<SearchScreen />, { db });
  await type('protein bar');
  await fireEvent.press(await screen.findByLabelText('Add Peanut butter protein bar'));
  const [entry] = await getDay(db, today());
  expect(entry.items[0]).toMatchObject({ foodId: `custom:${saved.id}`, amountLabel: '1 bar (60 g)' });
  expect(router.back).toHaveBeenCalled();
});

test('tapping a saved food opens it to log again', async () => {
  const db = await foodDb();
  const saved = await saveCustomFood(db, savedBar);
  await renderFood(<SearchScreen />, { db });
  await type('bar');
  await fireEvent.press(await screen.findByText('Peanut butter protein bar'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log/label', params: { food: saved.id } });
});

test('a saved food can go into a meal being added to', async () => {
  const db = await foodDb();
  await saveCustomFood(db, savedBar);
  jest.mocked(useLocalSearchParams).mockReturnValue({ addTo: 'draft' });
  await renderFood(
    <>
      <SearchScreen />
      <DraftProbe />
    </>,
    { db },
  );
  await type('bar');
  await fireEvent.press(await screen.findByLabelText('Add Peanut butter protein bar'));
  expect(screen.getByText('draft: Peanut butter protein bar')).toBeOnTheScreen();
});

test('a recent saved food opens its label to log again, not the food database', async () => {
  const bar = { ...quickItem('Protein bar', 240, 20), foodId: 'custom:abc', grams: 60, amountLabel: '1 bar (60 g)' };
  await renderFood(<SearchScreen />, { seed: [mealOn('Protein bar', [bar], { day: yesterday })] });
  await fireEvent.press(await screen.findByText('Protein bar'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log/label', params: { food: 'abc' } });
});

const chiliMeal = {
  name: 'My turkey chili',
  photoUri: null,
  makes: 4,
  items: [quickItem('Ground turkey', 900, 120), quickItem('Kidney beans', 980, 48)],
};

test('Your meals lists saved meals with their calories a serving', async () => {
  const db = await foodDb();
  await saveSavedMeal(db, chiliMeal);
  await renderFood(<SearchScreen />, { db });
  expect(await screen.findByText('Your meals')).toBeOnTheScreen();
  expect(screen.getByText('My turkey chili')).toBeOnTheScreen();
  expect(screen.getByText('1 serving · 470 kcal · 42 g protein')).toBeOnTheScreen();
});

test('+ on a saved meal logs one serving of it', async () => {
  const db = await foodDb();
  const meal = await saveSavedMeal(db, chiliMeal);
  await renderFood(<SearchScreen />, { db });
  await fireEvent.press(await screen.findByLabelText('Add My turkey chili'));
  const [entry] = await getDay(db, today());
  expect(entry).toMatchObject({ name: 'My turkey chili', savedMealId: meal.id, servings: 1 });
  expect(router.back).toHaveBeenCalled();
});

test('tapping a saved meal opens it to choose how much', async () => {
  const db = await foodDb();
  const meal = await saveSavedMeal(db, chiliMeal);
  await renderFood(<SearchScreen />, { db });
  await fireEvent.press(await screen.findByText('My turkey chili'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log/saved-meal/[id]', params: { id: meal.id } });
});

test('New opens the meal editor', async () => {
  await renderFood(<SearchScreen />);
  await fireEvent.press(await screen.findByText('New'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log/new-meal', params: {} });
});

test('typing filters Your meals', async () => {
  const db = await foodDb();
  await saveSavedMeal(db, chiliMeal);
  await saveSavedMeal(db, { ...chiliMeal, name: 'Overnight oats' });
  await renderFood(<SearchScreen />, { db });
  await type('chili');
  expect(await screen.findByText('My turkey chili')).toBeOnTheScreen();
  expect(screen.queryByText('Overnight oats')).toBeNull();
});

test('Your meals stays out of the way when adding to a meal', async () => {
  const db = await foodDb();
  await saveSavedMeal(db, chiliMeal);
  jest.mocked(useLocalSearchParams).mockReturnValue({ addTo: 'draft' });
  await renderFood(<SearchScreen />, { db });
  await screen.findByLabelText('Search foods');
  expect(screen.queryByText('Your meals')).toBeNull();
});

test('a saved meal edited elsewhere shows its new numbers when Search comes back into view', async () => {
  const db = await foodDb();
  const meal = await saveSavedMeal(db, chiliMeal);
  await renderFood(<SearchScreen />, { db });
  await screen.findByText('My turkey chili');
  await saveSavedMeal(db, { ...meal, name: 'Turkey chili', makes: 2 });
  await act(async () => mockListeners.focus());
  expect(await screen.findByText('Turkey chili')).toBeOnTheScreen();
  expect(screen.getByText('1 serving · 940 kcal · 84 g protein')).toBeOnTheScreen();
});

test('a query of only emoji or punctuation offers Quick add', async () => {
  await renderFood(<SearchScreen />);
  await type('🍕!!');
  expect(await screen.findByText('No match for “🍕!!”')).toBeOnTheScreen();
  expect(screen.getByText('Quick add “🍕!!”')).toBeOnTheScreen();
});

test("while a newer search runs, the last results stay up but can't be added", async () => {
  await renderFood(<SearchScreen />);
  await type('banana');
  expect(await screen.findByLabelText('Add Banana')).toBeEnabled();
  await type('egg');
  // The banana row is still showing from before, but its + is off until egg's results arrive.
  expect(screen.getByLabelText('Add Banana')).toBeDisabled();
  expect(await screen.findByLabelText('Add Egg, boiled')).toBeEnabled();
});

test('No match waits for Your foods to be read', async () => {
  const base = await foodDb();
  await saveCustomFood(base, { ...savedBar, name: 'Zzbar' });
  const { db, open } = slowReads(base, 'custom_food');
  await renderFood(<SearchScreen />, { db });
  await type('zzbar');
  // The food database has nothing, but Your foods hasn't answered yet.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
  expect(screen.queryByText('No match for “zzbar”')).toBeNull();
  await act(async () => open());
  expect(await screen.findByText('Your foods')).toBeOnTheScreen();
  expect(screen.queryByText('No match for “zzbar”')).toBeNull();
});

test('Your foods and Your meals rows show their photo', async () => {
  const db = await foodDb();
  await saveCustomFood(db, { ...savedBar, photoUri: 'bar.jpg' });
  await saveSavedMeal(db, { name: 'Protein bowl', photoUri: 'bowl.jpg', makes: 1, items: [quickItem('Bowl', 500, 40)] });
  await renderFood(<SearchScreen />, { db });
  await type('protein');
  expect(await screen.findByText('Your foods')).toBeOnTheScreen();
  const photos = screen.getAllByTestId('meal-photo').map((p) => JSON.stringify(p.props.source));
  expect(photos.some((uri) => uri.includes('bar.jpg'))).toBe(true);
  expect(photos.some((uri) => uri.includes('bowl.jpg'))).toBe(true);
});
