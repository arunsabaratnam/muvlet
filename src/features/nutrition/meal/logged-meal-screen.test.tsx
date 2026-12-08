import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Alert, Pressable, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';

import { today } from '../log/dates';
import { addEntry, addItem, getDay, getEntry } from '../log/repo';
import { entryTotals } from '../log/totals';
import { entryForSavedMeal, listSavedMeals, perServing, saveSavedMeal } from '../meals/saved-meals';
import { useFoodLog } from '../log/store';
import type { Db } from '@/lib/db/types';

import { failing, foodDb, mealOn, quickItem, renderFood, uncappedText } from '../test-utils';

import LoggedMealScreen from './logged-meal-screen';

const mockListeners: Record<string, () => void> = {};

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
  useNavigation: jest.fn(() => ({
    addListener: (event: string, listener: () => void) => {
      mockListeners[event] = listener;
      return () => delete mockListeners[event];
    },
  })),
}));
// The swipe itself is a native gesture; here its Remove is simply shown beside each row.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children, renderRightActions }: { children: React.ReactNode; renderRightActions?: () => React.ReactNode }) => (
    <>
      {children}
      {renderRightActions?.()}
    </>
  ),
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

/** The meal as stored, once the saves in flight have landed. */
const storedSoon = async (db: Awaited<ReturnType<typeof foodDb>>, id: string, check: (entry: Awaited<ReturnType<typeof getEntry>>) => void) =>
  waitFor(async () => check(await getEntry(db, id)));

test('half a portion halves the totals and saves at once, staying on the meal', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByLabelText('Half'));
  expect(screen.getByText('235 kcal')).toBeOnTheScreen();
  await storedSoon(db, id, (entry) => expect(entry?.portion).toBe(0.5));
  expect(router.back).not.toHaveBeenCalled();
  expect(screen.queryByText('Save changes')).toBeNull();
});

test('a change shows Saved once it has saved', async () => {
  await openBowl();
  await fireEvent.press(await screen.findByLabelText('Half'));
  expect(await screen.findByText('Saved')).toBeOnTheScreen();
});

test("a save that fails puts the screen back and says so, and stays", async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const base = await foodDb({ seed: [bowl] });
  const [entry] = await getDay(base, today());
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  await renderFood(<LoggedMealScreen />, { db: failing(base, 'writes') });
  await fireEvent.press(await screen.findByLabelText('Half'));
  await waitFor(() => expect(alert).toHaveBeenCalledWith("Couldn't save that", expect.any(String)));
  expect(screen.getByLabelText('All')).toBeChecked();
  expect(screen.getByText('470 kcal')).toBeOnTheScreen();
  expect(router.back).not.toHaveBeenCalled();
  alert.mockRestore();
});

/** The same database, with its reads and its writes each held while asked. */
function gated(db: Db) {
  const held: Record<'reads' | 'writes', { wait: Promise<void>; open: () => void } | null> = { reads: null, writes: null };
  const pass = async (kind: 'reads' | 'writes') => {
    while (held[kind]) await held[kind]!.wait;
  };
  const gatedDb: Db = {
    execAsync: (sql) => db.execAsync(sql),
    runAsync: async (sql, ...params) => (await pass('writes'), db.runAsync(sql, ...params)),
    getAllAsync: async (sql, ...params) => (await pass('reads'), db.getAllAsync(sql, ...params)),
    getFirstAsync: async (sql, ...params) => (await pass('reads'), db.getFirstAsync(sql, ...params)),
    withTransactionAsync: async (task) => (await pass('writes'), db.withTransactionAsync(task)),
  };
  return {
    db: gatedDb,
    hold: (kind: 'reads' | 'writes') => {
      let open = () => {};
      const wait = new Promise<void>((resolve) => (open = resolve));
      held[kind] = { wait, open };
    },
    open: async (kind: 'reads' | 'writes') => {
      const gate = held[kind];
      held[kind] = null;
      await act(async () => gate?.open());
    },
  };
}

test('two quick changes never show the first again while the second saves', async () => {
  const base = await foodDb({ seed: [bowl] });
  const [entry] = await getDay(base, today());
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  const gate = gated(base);
  await renderFood(<LoggedMealScreen />, { db: gate.db });
  await screen.findByLabelText('Half');
  // Half saves, but its read-back waits.
  gate.hold('reads');
  await fireEvent.press(screen.getByLabelText('Half'));
  // Three quarters waits to be written; meanwhile Half's read-back lands.
  gate.hold('writes');
  await fireEvent.press(screen.getByLabelText('Three quarters'));
  await gate.open('reads');
  // Three quarters is written; its read-back waits.
  gate.hold('reads');
  await gate.open('writes');
  expect(screen.getByLabelText('Three quarters')).toBeChecked();
  await gate.open('reads');
  expect(screen.getByLabelText('Three quarters')).toBeChecked();
  expect((await getEntry(base, entry.id))?.portion).toBe(0.75);
});

test('Done on a food whose grams are unchanged writes nothing', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByRole('button', { name: /^Grilled chicken, 130 g,/ }));
  await fireEvent.press(screen.getByText('Done'));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(screen.queryByText('Saved')).toBeNull();
  expect((await getEntry(db, id))?.items[0].nutrients.calories).toBe(210);
});

test('a remove that fails takes its Undo away', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const base = await foodDb({ seed: [bowl] });
  const [entry] = await getDay(base, today());
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  await renderFood(<LoggedMealScreen />, { db: failing(base, 'writes') });
  await fireEvent.press(await screen.findByRole('button', { name: 'Remove White rice' }));
  await waitFor(() => expect(alert).toHaveBeenCalledWith("Couldn't save that", expect.any(String)));
  expect(screen.getByText('White rice')).toBeOnTheScreen();
  expect(screen.queryByText('White rice removed')).toBeNull();
  alert.mockRestore();
});

test('Log again sits at the end of the page, after Add item', async () => {
  await openBowl();
  await screen.findByRole('button', { name: 'Log again' });
  const buttons = screen.getAllByRole('button');
  const at = (label: string) => buttons.findIndex((button) => within(button).queryByText(label) !== null);
  expect(at('Log again')).toBeGreaterThan(at('Add item'));
});

test('tapping the portion already chosen writes nothing', async () => {
  await openBowl();
  await fireEvent.press(await screen.findByLabelText('All'));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(screen.queryByText('Saved')).toBeNull();
});

test('changing the grams works the item out again', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByRole('button', { name: /^Grilled chicken, 130 g,/ }));
  await fireEvent.changeText(screen.getByLabelText('Grams'), '200');
  await fireEvent.press(screen.getByText('Done'));
  // 161.5 kcal per 100 g × 200 g = 323 kcal; with the rice, 583.
  expect(await screen.findByText('583 kcal')).toBeOnTheScreen();
  await storedSoon(db, id, (saved) => {
    expect(saved?.items[0].grams).toBe(200);
    expect(saved?.items[0].nutrients.calories).toBe(323);
  });
});

test('going back keeps what was changed', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByLabelText('Half'));
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(router.back).toHaveBeenCalled();
  await storedSoon(db, id, (entry) => expect(entry?.portion).toBe(0.5));
});

test('Log again adds a copy for now', async () => {
  const { db } = await openBowl();
  await fireEvent.press(await screen.findByText('Log again'));
  expect(await getDay(db, today())).toHaveLength(2);
});

test('a new name saves when typing ends', async () => {
  const { db, id } = await openBowl();
  const field = await screen.findByLabelText('Meal name');
  await fireEvent.changeText(field, 'Post-gym bowl');
  await fireEvent(field, 'endEditing');
  await storedSoon(db, id, (entry) => expect(entry?.name).toBe('Post-gym bowl'));
});

test('a name being typed saves when the screen is left', async () => {
  const { db, id } = await openBowl();
  await fireEvent.changeText(await screen.findByLabelText('Meal name'), 'Post-gym bowl');
  await act(async () => mockListeners.beforeRemove());
  await storedSoon(db, id, (entry) => expect(entry?.name).toBe('Post-gym bowl'));
});

test('a blank name keeps the old one', async () => {
  const { db, id } = await openBowl();
  const field = await screen.findByLabelText('Meal name');
  await fireEvent.changeText(field, '   ');
  await fireEvent(field, 'endEditing');
  expect(screen.getByDisplayValue('Chicken rice bowl')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Half'));
  await storedSoon(db, id, (entry) => {
    expect(entry?.portion).toBe(0.5);
    expect(entry?.name).toBe('Chicken rice bowl');
  });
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

test('each food shows its amount and protein, with its calories', async () => {
  await openBowl();
  expect(await screen.findByText('130 g · 36 g protein')).toBeOnTheScreen();
  expect(screen.getByText('210 kcal')).toBeOnTheScreen();
  // A quick add has no amount: just its protein.
  expect(screen.getByText('5 g protein')).toBeOnTheScreen();
});

test('a food row tells VoiceOver everything it shows', async () => {
  await openBowl();
  expect(await screen.findByRole('button', { name: 'Grilled chicken, 130 g, 36 g protein, 210 kcal' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'White rice, 5 g protein, 260 kcal' })).toBeOnTheScreen();
});

test('in Just meals a food row shows its protein, not calories', async () => {
  const db = await foodDb({ seed: [bowl], overrides: { showFirst: 'meals' } });
  const [entry] = await getDay(db, today());
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  await renderFood(<LoggedMealScreen />, { db });
  expect(await screen.findByRole('button', { name: 'Grilled chicken, 130 g, 36 g protein' })).toBeOnTheScreen();
  expect(screen.getByText('36 g protein')).toBeOnTheScreen();
  expect(screen.queryByText(/kcal/)).toBeNull();
});

test('the When pill gives the time with AM or PM', async () => {
  await openBowl();
  expect(await screen.findByRole('button', { name: 'Today · Lunch · 12:40 PM' })).toBeOnTheScreen();
});

test('the name says it can be renamed', async () => {
  await openBowl();
  expect(await screen.findByLabelText('Meal name')).toHaveProp('accessibilityHint', 'Rename this meal');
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

test('a food added from Search is in the meal, with the other changes', async () => {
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
  await storedSoon(db, entry.id, (saved) => expect(saved?.portion).toBe(0.5));
  await fireEvent.press(screen.getByText('add a banana'));
  expect(await screen.findByText('Banana')).toBeOnTheScreen();
  const saved = await getEntry(db, entry.id);
  expect(saved?.portion).toBe(0.5);
  expect(saved?.items.map((i) => i.name)).toEqual(['Grilled chicken', 'White rice', 'Banana']);
});

test('an item can be removed from a logged meal', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByRole('button', { name: /^Grilled chicken, 130 g,/ }));
  await fireEvent.press(screen.getByText('Remove from meal'));
  expect(screen.queryByText('Grilled chicken')).toBeNull();
  await storedSoon(db, id, (entry) => expect(entry?.items.map((i) => i.name)).toEqual(['White rice']));
});

test('removing a food saves at once, and Undo puts it back where it was', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByRole('button', { name: /^Grilled chicken, 130 g,/ }));
  await fireEvent.press(screen.getByText('Remove from meal'));
  expect(screen.getByText('Grilled chicken removed')).toBeOnTheScreen();
  await storedSoon(db, id, (entry) => expect(entry?.items.map((i) => i.name)).toEqual(['White rice']));
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await storedSoon(db, id, (entry) =>
    expect(entry?.items.map((i) => i.name)).toEqual(['Grilled chicken', 'White rice']),
  );
  expect(screen.queryByText('Grilled chicken removed')).toBeNull();
});

test('Undo after a further edit puts the food back and keeps the edit', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByRole('button', { name: /^Grilled chicken, 130 g,/ }));
  await fireEvent.press(screen.getByText('Remove from meal'));
  await fireEvent.press(screen.getByRole('button', { name: /^White rice,/ }));
  await fireEvent.changeText(screen.getByLabelText('Calories'), '310');
  await fireEvent.press(screen.getByText('Done'));
  await storedSoon(db, id, (entry) => expect(entry?.items[0].nutrients.calories).toBe(310));
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await storedSoon(db, id, (entry) => {
    expect(entry?.items.map((i) => i.name)).toEqual(['Grilled chicken', 'White rice']);
    expect(entry?.items[1].nutrients.calories).toBe(310);
  });
});

test("a food's swipe Remove removes it, with Undo", async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByRole('button', { name: 'Remove Grilled chicken' }));
  expect(screen.getByText('Grilled chicken removed')).toBeOnTheScreen();
  await storedSoon(db, id, (entry) => expect(entry?.items.map((i) => i.name)).toEqual(['White rice']));
});

test("VoiceOver's Remove action on a food removes it", async () => {
  const { db, id } = await openBowl();
  await fireEvent(await screen.findByRole('button', { name: /^White rice,/ }), 'accessibilityAction', {
    nativeEvent: { actionName: 'remove' },
  });
  expect(screen.getByText('White rice removed')).toBeOnTheScreen();
  await storedSoon(db, id, (entry) => expect(entry?.items.map((i) => i.name)).toEqual(['Grilled chicken']));
});

test('an item without a weight can be removed too', async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByRole('button', { name: /^White rice,/ }));
  expect(screen.queryByLabelText('Grams')).toBeNull();
  await fireEvent.press(screen.getByText('Remove from meal'));
  await storedSoon(db, id, (entry) => expect(entry?.items.map((i) => i.name)).toEqual(['Grilled chicken']));
});

test("a quick add's numbers can be changed and saved", async () => {
  const { db, id } = await openBowl();
  await fireEvent.press(await screen.findByRole('button', { name: /^White rice,/ }));
  await fireEvent.changeText(screen.getByLabelText('Calories'), '310');
  await fireEvent.changeText(screen.getByLabelText('Protein'), '6');
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByText('520 kcal')).toBeOnTheScreen();
  await storedSoon(db, id, (entry) =>
    expect(entry?.items.find((i) => i.name === 'White rice')?.nutrients).toEqual({ calories: 310, protein: 6, carbs: 0, fat: 0 }),
  );
});

test("Done on a quick add's numbers with nothing changed writes nothing", async () => {
  const db = await foodDb({ seed: [mealOn('Shake', [quickItem('Shake', 180, 12.34)], { day: today() })] });
  const [entry] = await getDay(db, today());
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  await renderFood(<LoggedMealScreen />, { db });
  await fireEvent.press(await screen.findByRole('button', { name: /^Shake,/ }));
  await fireEvent.press(screen.getByText('Done'));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(screen.queryByText('Saved')).toBeNull();
  expect((await getEntry(db, entry.id))?.items[0].nutrients.protein).toBe(12.34);
});

test("a quick add's numbers refuse what can't be real", async () => {
  await openBowl();
  await fireEvent.press(await screen.findByRole('button', { name: /^White rice,/ }));
  await fireEvent.changeText(screen.getByLabelText('Calories'), '99999');
  expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
});

test("in Just meals, a quick add's numbers are protein only", async () => {
  const db = await foodDb({ seed: [bowl], overrides: { showFirst: 'meals' } });
  const [entry] = await getDay(db, today());
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  await renderFood(<LoggedMealScreen />, { db });
  await fireEvent.press(await screen.findByRole('button', { name: /^White rice,/ }));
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
  await storedSoon(db, id, (entry) => expect(entry?.servings).toBe(2));
});

test('extras show under Added this time and count once', async () => {
  const { db, id } = await openSavedMeal({ withCheddar: true });
  expect(screen.getByText('Added this time')).toBeOnTheScreen();
  expect(screen.getByText('Cheddar')).toBeOnTheScreen();
  expect(screen.queryByText('Ground turkey')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '2 servings, 940 kcal' }));
  await storedSoon(db, id, (entry) => expect(entryTotals(entry!).calories).toBeCloseTo(940 + 80));
});

/** Opens the "…" menu. */
const openMore = async () => fireEvent.press(await screen.findByRole('button', { name: 'More' }));

test('Save to my meals, from More, saves a logged meal for next time', async () => {
  const { db } = await openBowl();
  await openMore();
  await fireEvent.press(screen.getByRole('button', { name: 'Save to my meals' }));
  const [saved] = await listSavedMeals(db);
  expect(saved).toMatchObject({ name: 'Chicken rice bowl', makes: 1 });
  expect(saved.items.map((i) => i.name)).toEqual(['Grilled chicken', 'White rice']);
  expect(await screen.findByText('Saved to my meals')).toBeOnTheScreen();
  await openMore();
  expect(screen.getByRole('button', { name: 'Saved to my meals' })).toBeDisabled();
});

test('the page has one button, Log again; Delete meal is in More', async () => {
  await openBowl();
  expect(await screen.findByRole('button', { name: 'Log again' })).toBeOnTheScreen();
  expect(screen.queryByText('Delete meal')).toBeNull();
  expect(screen.queryByText('Save to my meals')).toBeNull();
  await openMore();
  expect(screen.getByRole('button', { name: 'Delete meal' })).toBeOnTheScreen();
});

test("a meal already saved reads Saved on a revisit; a different one with its name doesn't", async () => {
  const { db } = await openBowl();
  await openMore();
  await fireEvent.press(screen.getByRole('button', { name: 'Save to my meals' }));
  // Coming back to it later.
  await renderFood(<LoggedMealScreen />, { db });
  await openMore();
  expect(await screen.findByRole('button', { name: 'Saved to my meals' })).toBeDisabled();

  const other = await addEntry(db, mealOn('Chicken rice bowl', [quickItem('Tofu', 300, 20)], { day: today() }));
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: other.id });
  await renderFood(<LoggedMealScreen />, { db });
  await openMore();
  expect(await screen.findByRole('button', { name: 'Save to my meals' })).toBeEnabled();
});

test("a saved meal has nothing to save again: More holds only Delete", async () => {
  await openSavedMeal();
  await openMore();
  expect(screen.queryByRole('button', { name: 'Save to my meals' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Delete meal' })).toBeOnTheScreen();
});

test('Save to my meals saves what was eaten: a half portion saves half', async () => {
  const { db } = await openBowl();
  await fireEvent.press(await screen.findByLabelText('Half'));
  await openMore();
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
