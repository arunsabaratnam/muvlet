import { migrate } from '@/lib/db/migrate';
import { createTestDb } from '@/lib/db/test-db';

import { addEntry, getDay } from '../log/repo';
import { entryTotals } from '../log/totals';
import type { NewItem } from '../log/types';

import {
  deleteSavedMeal,
  entryForSavedMeal,
  getSavedMeal,
  listSavedMeals,
  perServing,
  saveSavedMeal,
  servingItems,
  stepMakes,
  type SavedMeal,
} from './saved-meals';

async function freshDb() {
  const db = await createTestDb();
  await migrate(db);
  return db;
}

function ingredient(name: string, calories: number, protein: number, grams: number | null = null): NewItem {
  return {
    foodId: null,
    name,
    grams,
    amountLabel: null,
    per100g: null,
    nutrients: { calories, protein, carbs: 0, fat: 0 },
    fruitVegGrams: 0,
    extra: false,
  };
}

const chili: Omit<SavedMeal, 'id'> = {
  name: 'My turkey chili',
  photoUri: null,
  makes: 4,
  items: [
    ingredient('Ground turkey', 900, 120, 600),
    ingredient('Kidney beans', 610, 40),
    ingredient('Diced tomatoes', 160, 8),
    ingredient('Onion & peppers', 210, 0),
  ],
};
const when = { day: '2026-12-07', slot: 'dinner' as const, time: '18:30' };

test('a saved meal comes back with its ingredients in order', async () => {
  const db = await freshDb();
  const saved = await saveSavedMeal(db, chili);
  const read = await getSavedMeal(db, saved.id);
  expect(read).toEqual(saved);
  expect(read?.items.map((i) => i.name)).toEqual(['Ground turkey', 'Kidney beans', 'Diced tomatoes', 'Onion & peppers']);
});

test('saving again replaces the ingredients', async () => {
  const db = await freshDb();
  const saved = await saveSavedMeal(db, chili);
  await saveSavedMeal(db, { ...saved, name: 'Turkey chili', items: [ingredient('Turkey', 900, 120)] });
  const read = await getSavedMeal(db, saved.id);
  expect(read?.name).toBe('Turkey chili');
  expect(read?.items.map((i) => i.name)).toEqual(['Turkey']);
});

test('list finds meals by every word, newest first, and leaves out deleted ones', async () => {
  const db = await freshDb();
  const first = await saveSavedMeal(db, chili);
  await saveSavedMeal(db, { ...chili, name: 'Chicken rice bowl' });
  expect((await listSavedMeals(db)).map((m) => m.name)).toEqual(['Chicken rice bowl', 'My turkey chili']);
  expect((await listSavedMeals(db, 'chili turkey')).map((m) => m.name)).toEqual(['My turkey chili']);
  await deleteSavedMeal(db, first.id);
  expect((await listSavedMeals(db)).map((m) => m.name)).toEqual(['Chicken rice bowl']);
  expect(await getSavedMeal(db, first.id)).toBeNull();
});

test('per serving divides the whole meal by what it makes', () => {
  const meal = { ...chili, id: 'm' };
  expect(perServing(meal)).toEqual({ calories: 470, protein: 42, carbs: 0, fat: 0 });
  expect(servingItems(meal)[0]).toMatchObject({ name: 'Ground turkey', grams: 150, nutrients: { calories: 225, protein: 30 } });
});

test('logging 2 servings of a meal that makes 4 counts half the pot', async () => {
  const db = await freshDb();
  const meal = await saveSavedMeal(db, chili);
  const entry = await addEntry(db, entryForSavedMeal(meal, 2, when));
  expect(entry).toMatchObject({ name: 'My turkey chili', savedMealId: meal.id, servings: 2, portion: 1 });
  expect(entryTotals(entry).calories).toBe(940);
});

test("editing the saved meal later doesn't change a logged day", async () => {
  const db = await freshDb();
  const meal = await saveSavedMeal(db, chili);
  await addEntry(db, entryForSavedMeal(meal, 1, when));
  await saveSavedMeal(db, { ...meal, items: [ingredient('Turkey', 4000, 0)] });
  const [logged] = await getDay(db, '2026-12-07');
  expect(entryTotals(logged).calories).toBe(470);
});

test('makes goes up and down in whole servings, never below 1 or above 50', () => {
  expect(stepMakes(4, 1)).toBe(5);
  expect(stepMakes(4, -1)).toBe(3);
  expect(stepMakes(1, -1)).toBe(1);
  expect(stepMakes(50, 1)).toBe(50);
});

test('list finds meals whatever their accents and capitals', async () => {
  const db = await freshDb();
  await saveSavedMeal(db, { ...chili, name: 'Crème brûlée' });
  for (const query of ['crème', 'creme', 'BRÛLÉE', 'brulee']) {
    expect((await listSavedMeals(db, query)).map((m) => m.name)).toEqual(['Crème brûlée']);
  }
});
