import { fireEvent, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';

import { today } from '../log/dates';
import { addEntry, addItem, getDay, getEntry } from '../log/repo';
import { entryTotals } from '../log/totals';
import { entryForSavedMeal, listSavedMeals, perServing, saveSavedMeal } from '../meals/saved-meals';
import { useFoodLog } from '../log/store';
import { failing, foodDb, mealOn, quickItem, renderFood, uncappedText } from '../test-utils';

import LoggedMealScreen from './logged-meal-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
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

const chicken = {
  ...quickItem('Grilled chicken', 210, 36),
  grams: 130,
  per100g: { calories: 161.5, protein: 27.7, carbs: 0, fat: 5.4 },
};
const bowl = mealOn('Chicken rice bowl', [chicken, quickItem('White rice', 260, 5)], {
  day: today(),
});

/** Opens the screen on a database holding the bowl, with the route pointing at it. */
async function openBowl() {
  const db = await foodDb({ seed: [bowl] });
  const [entry] = await getDay(db, today());
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  await renderFood(<LoggedMealScreen />, { db });
  return { db, id: entry.id };
}

beforeEach(() => {
  jest.mocked(router.back).mockClear();
});

test('the meal shows its name, items and totals', async () => {
  await openBowl();
  expect(await screen.findByDisplayValue('Chicken rice bowl')).toBeOnTheScreen();
  expect(screen.getByText('Grilled chicken')).toBeOnTheScreen();
  expect(screen.getByText('White rice')).toBeOnTheScreen();
  expect(screen.getByText('470 kcal')).toBeOnTheScreen();
});

test('half a portion halves the totals, and saving keeps it', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByLabelText('Half'));
  expect(screen.getByText('235 kcal')).toBeOnTheScreen();
  expect((await getEntry(db, id))?.portion).toBe(1);
  await fireEvent.press(screen.getByText('Save changes'));
  expect((await getEntry(db, id))?.portion).toBe(0.5);
  expect(router.back).toHaveBeenCalled();
});

test('changing the grams works the item out again', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByLabelText('Grilled chicken amount, 130 grams'));
  await fireEvent.changeText(screen.getByLabelText('Grams'), '200');
  await fireEvent.press(screen.getByText('Done'));
  // 161.5 kcal per 100 g × 200 g = 323 kcal; with the rice, 583.
  expect(await screen.findByText('583 kcal')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Save changes'));
  const saved = await getEntry(db, id);
  expect(saved?.items[0].grams).toBe(200);
  expect(saved?.items[0].nutrients.calories).toBe(323);
});

test('going back without saving keeps the meal as it was', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByLabelText('Half'));
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(router.back).toHaveBeenCalled();
  expect((await getEntry(db, id))?.portion).toBe(1);
});

test('Log again adds a copy for now', async () => {
  const { db } = await openBowl();
  await fireEvent.press(await screen.findByText('Log again'));
  expect(await getDay(db, today())).toHaveLength(2);
});

test('a blank name keeps the old one', async () => {
  const { db, id } = await openBowl();
  await fireEvent.changeText(await screen.findByLabelText('Meal name'), '   ');
  await fireEvent.press(screen.getByLabelText('Half'));
  await fireEvent.press(screen.getByText('Save changes'));
  expect((await getEntry(db, id))?.name).toBe('Chicken rice bowl');
});

test("if the meal can't be read, it says so and there's a way back", async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'anything' });
  await renderFood(<LoggedMealScreen />, { db: failing(await foodDb(), 'reads') });
  expect(await screen.findByText("Couldn't load this meal")).toBeOnTheScreen();
  expect(screen.getByLabelText('Back')).toBeOnTheScreen();
});

test('the When pill is a full-size touch target', async () => {
  await openBowl();
  const pill = await screen.findByRole('button', { name: /Today · Lunch/ });
  expect(pill).toHaveStyle({ minHeight: 44 });
});

test('the logged meal grows with the text size, but only so far', async () => {
  await openBowl();
  await screen.findByText('In this meal');
  expect(uncappedText()).toEqual([]);
});

test('Add item opens Search for this meal', async () => {
  const { id } = await openBowl();
  await fireEvent.press(await screen.findByText('Add item'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log/search', params: { addTo: id } });
});

/** Stands in for the food page adding a banana to the meal while this screen is open. */
function AddBanana({ id }: { id: string }) {
  const log = useFoodLog();
  return (
    <Pressable onPress={() => log.addItem(id, { ...quickItem('Banana', 122, 1), foodId: '1004', grams: 126 })}>
      <Text>add a banana</Text>
    </Pressable>
  );
}

test('a food added while editing joins the edits instead of wiping them', async () => {
  const db = await foodDb({ seed: [bowl] });
  const [entry] = await getDay(db, today());
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  await renderFood(
    <>
      <LoggedMealScreen />
      <AddBanana id={entry.id} />
    </>,
    { db },
  );
  await fireEvent.press(await screen.findByLabelText('Half'));
  await fireEvent.press(screen.getByText('add a banana'));
  expect(await screen.findByText('Banana')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Save changes'));
  const saved = await getEntry(db, entry.id);
  expect(saved?.portion).toBe(0.5);
  expect(saved?.items.map((i) => i.name)).toEqual(['Grilled chicken', 'White rice', 'Banana']);
});

test('an item can be removed from a logged meal', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByLabelText('Grilled chicken amount, 130 grams'));
  await fireEvent.press(screen.getByText('Remove from meal'));
  expect(screen.queryByText('Grilled chicken')).toBeNull();
  await fireEvent.press(screen.getByText('Save changes'));
  expect((await getEntry(db, id))?.items.map((i) => i.name)).toEqual(['White rice']);
});

test('an item without a weight can be removed too', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByLabelText('Edit White rice'));
  expect(screen.queryByLabelText('Grams')).toBeNull();
  await fireEvent.press(screen.getByText('Remove from meal'));
  await fireEvent.press(screen.getByText('Save changes'));
  expect((await getEntry(db, id))?.items.map((i) => i.name)).toEqual(['Grilled chicken']);
});

test("a quick add's numbers can be changed and saved", async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByLabelText('Edit White rice'));
  await fireEvent.changeText(screen.getByLabelText('Calories'), '310');
  await fireEvent.changeText(screen.getByLabelText('Protein'), '6');
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByText('520 kcal')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  await fireEvent.press(screen.getByText('Save changes'));
  const rice = (await getEntry(db, id))?.items.find((i) => i.name === 'White rice');
  expect(rice?.nutrients).toEqual({ calories: 310, protein: 6, carbs: 0, fat: 0 });
});

test("a quick add's numbers refuse what can't be real", async () => {
  await openBowl();
  await fireEvent.press(await screen.findByLabelText('Edit White rice'));
  await fireEvent.changeText(screen.getByLabelText('Calories'), '99999');
  expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
});

test("in Just meals, a quick add's numbers are protein only", async () => {
  const db = await foodDb({ seed: [bowl], overrides: { showFirst: 'meals' } });
  const [entry] = await getDay(db, today());
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  await renderFood(<LoggedMealScreen />, { db });
  await fireEvent.press(await screen.findByLabelText('Edit White rice'));
  expect(screen.getByLabelText('Protein')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Calories')).toBeNull();
});

const chili = {
  name: 'My turkey chili',
  photoUri: null,
  makes: 4,
  items: [quickItem('Ground turkey', 900, 120), quickItem('Kidney beans', 980, 48)],
};

/** Opens a logged serving of a saved meal (with an extra cheddar when asked). */
async function openSavedMeal({ withCheddar = false } = {}) {
  const db = await foodDb();
  const meal = await saveSavedMeal(db, chili);
  const entry = await addEntry(db, entryForSavedMeal(meal, 1, { day: today(), slot: 'dinner', time: '18:30' }));
  if (withCheddar) await addItem(db, entry.id, quickItem('Cheddar', 80, 5));
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  await renderFood(<LoggedMealScreen />, { db });
  await screen.findByDisplayValue('My turkey chili');
  return { db, id: entry.id };
}

test('a logged saved meal changes by servings, not portion', async () => {
  const { db, id } = await openSavedMeal();
  expect(screen.queryByLabelText('Half')).toBeNull();
  expect(screen.getByRole('button', { name: '1 serving, 470 kcal' })).toBeSelected();
  await fireEvent.press(screen.getByRole('button', { name: '2 servings, 940 kcal' }));
  await fireEvent.press(screen.getByText('Save changes'));
  expect((await getEntry(db, id))?.servings).toBe(2);
});

test('extras show under Added this time and count once', async () => {
  const { db, id } = await openSavedMeal({ withCheddar: true });
  expect(screen.getByText('Added this time')).toBeOnTheScreen();
  expect(screen.getByText('Cheddar')).toBeOnTheScreen();
  expect(screen.queryByText('Ground turkey')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '2 servings, 940 kcal' }));
  await fireEvent.press(screen.getByText('Save changes'));
  expect(entryTotals((await getEntry(db, id))!).calories).toBeCloseTo(940 + 80);
});

test('Save to my meals saves a logged meal for next time', async () => {
  const { db } = await openBowl();
  await fireEvent.press(await screen.findByRole('button', { name: 'Save to my meals' }));
  const [saved] = await listSavedMeals(db);
  expect(saved).toMatchObject({ name: 'Chicken rice bowl', makes: 1 });
  expect(saved.items.map((i) => i.name)).toEqual(['Grilled chicken', 'White rice']);
  expect(screen.getByRole('button', { name: 'Saved to my meals' })).toBeDisabled();
});

test("a meal already saved reads Saved on a revisit; a different one with its name doesn't", async () => {
  const { db } = await openBowl();
  await fireEvent.press(await screen.findByRole('button', { name: 'Save to my meals' }));
  // Coming back to it later.
  await renderFood(<LoggedMealScreen />, { db });
  expect(await screen.findByRole('button', { name: 'Saved to my meals' })).toBeDisabled();

  const other = await addEntry(db, mealOn('Chicken rice bowl', [quickItem('Tofu', 300, 20)], { day: today() }));
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: other.id });
  await renderFood(<LoggedMealScreen />, { db });
  expect(await screen.findByRole('button', { name: 'Save to my meals' })).toBeEnabled();
});

test('a saved meal has nothing to save again', async () => {
  await openSavedMeal();
  expect(screen.queryByRole('button', { name: 'Save to my meals' })).toBeNull();
});

test('Save to my meals saves what was eaten: a half portion saves half', async () => {
  const { db } = await openBowl();
  await fireEvent.press(await screen.findByLabelText('Half'));
  await fireEvent.press(screen.getByRole('button', { name: 'Save to my meals' }));
  const [saved] = await listSavedMeals(db);
  expect(perServing(saved).calories).toBeCloseTo((210 + 260) / 2);
});

test("Just meals shows a logged saved meal's servings by protein, not calories", async () => {
  const db = await foodDb({ overrides: { showFirst: 'meals' } });
  const meal = await saveSavedMeal(db, chili);
  const entry = await addEntry(db, entryForSavedMeal(meal, 1, { day: today(), slot: 'dinner', time: '18:30' }));
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  await renderFood(<LoggedMealScreen />, { db });
  await screen.findByDisplayValue('My turkey chili');
  expect(screen.getByRole('button', { name: /^1 serving, \d+ grams? of protein$|^1 serving, \d+ g protein$/ })).toBeOnTheScreen();
  expect(screen.queryByText(/kcal/)).toBeNull();
});
