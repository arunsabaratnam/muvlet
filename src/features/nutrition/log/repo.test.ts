import { migrate } from '@/lib/db/migrate';
import { createTestDb } from '@/lib/db/test-db';

import {
  addEntry,
  addItem,
  dayNutrients,
  getDay,
  getEntry,
  pastDays,
  recentEntries,
  restore,
  saveEntry,
  softDelete,
} from './repo';
import { dayTotals, entryTotals } from './totals';
import type { NewEntry, NewItem } from './types';

async function freshDb() {
  const db = await createTestDb();
  await migrate(db);
  return db;
}

function food(name: string, calories: number, changes: Partial<NewItem> = {}): NewItem {
  return {
    foodId: null,
    name,
    grams: null,
    amountLabel: null,
    per100g: null,
    nutrients: { calories, protein: 0, carbs: 0, fat: 0 },
    fruitVegGrams: 0,
    extra: false,
    ...changes,
  };
}

function meal(changes: Partial<NewEntry> = {}): NewEntry {
  return {
    day: '2026-12-07',
    slot: 'lunch',
    time: '12:40',
    name: 'Chicken rice bowl',
    photoUri: null,
    savedMealId: null,
    servings: null,
    portion: 1,
    items: [
      food('Grilled chicken', 210, { grams: 130, per100g: { calories: 161.5, protein: 27.7, carbs: 0, fat: 5.4 } }),
      food('White rice', 260),
    ],
    ...changes,
  };
}

test('an added entry comes back with its items in order', async () => {
  const db = await freshDb();
  const added = await addEntry(db, meal());
  const read = await getEntry(db, added.id);
  expect(read).toEqual(added);
  expect(read?.items.map((i) => i.name)).toEqual(['Grilled chicken', 'White rice']);
  expect(read?.items[0].per100g?.protein).toBe(27.7);
  expect(read?.items[1].per100g).toBeNull();
});

test('a day leaves out other days and deleted entries, earliest first', async () => {
  const db = await freshDb();
  await addEntry(db, meal({ name: 'Dinner', time: '19:00', slot: 'dinner' }));
  await addEntry(db, meal({ name: 'Breakfast', time: '08:10', slot: 'breakfast' }));
  await addEntry(db, meal({ name: 'Yesterday', day: '2026-12-06' }));
  const gone = await addEntry(db, meal({ name: 'Deleted' }));
  await softDelete(db, gone.id);
  expect((await getDay(db, '2026-12-07')).map((e) => e.name)).toEqual(['Breakfast', 'Dinner']);
  expect(await getEntry(db, gone.id)).toBeNull();
});

test('restore brings a deleted entry back', async () => {
  const db = await freshDb();
  const added = await addEntry(db, meal());
  await softDelete(db, added.id);
  await restore(db, added.id);
  expect(await getEntry(db, added.id)).toEqual(added);
});

test('saving replaces the fields and the items', async () => {
  const db = await freshDb();
  const added = await addEntry(db, meal());
  const edited = {
    ...added,
    name: 'Rice bowl',
    portion: 0.5,
    day: '2026-12-06',
    items: [{ ...added.items[1], grams: 150 }],
  };
  await saveEntry(db, edited);
  expect(await getEntry(db, added.id)).toEqual(edited);
});

test('dayNutrients sums each day and skips deleted entries', async () => {
  const db = await freshDb();
  await addEntry(db, meal());
  await addEntry(db, meal({ day: '2026-12-06', portion: 0.5 }));
  const gone = await addEntry(db, meal({ day: '2026-12-06' }));
  await softDelete(db, gone.id);
  expect(await dayNutrients(db, '2026-12-01', '2026-12-07')).toEqual([
    { day: '2026-12-06', calories: 235, protein: 0 },
    { day: '2026-12-07', calories: 470, protein: 0 },
  ]);
});

test("day totals in SQL match the day's meals", async () => {
  const db = await freshDb();
  const protein = (name: string, calories: number, grams: number, extra = false) =>
    food(name, calories, { nutrients: { calories, protein: grams, carbs: 0, fat: 0 }, extra });
  // A saved meal at 2 servings with cheese added once, half a bowl, and a deleted snack.
  await addEntry(
    db,
    meal({
      savedMealId: 'chili',
      servings: 2,
      items: [protein('Turkey chili', 470, 42), protein('Cheese', 110, 7, true)],
    }),
  );
  await addEntry(db, meal({ portion: 0.5, items: [protein('Rice bowl', 580, 44)] }));
  const gone = await addEntry(db, meal({ items: [protein('Protein bar', 240, 20)] }));
  await softDelete(db, gone.id);

  const totals = dayTotals(await getDay(db, '2026-12-07'));
  const [day] = await dayNutrients(db, '2026-12-07', '2026-12-07');
  expect(day.calories).toBeCloseTo(totals.calories);
  expect(day.protein).toBeCloseTo(totals.protein);
  expect(day).toEqual({ day: '2026-12-07', calories: 470 * 2 + 110 + 290, protein: 42 * 2 + 7 + 22 });
});

test('a day logged only as photo meals is listed, but its totals count only days with foods', async () => {
  const db = await freshDb();
  await addEntry(db, meal({ day: '2026-12-05', photoUri: 'lunch.jpg', items: [] }));
  await addEntry(db, meal({ day: '2026-12-06', photoUri: 'dinner.jpg', items: [] }));
  await addEntry(db, meal({ day: '2026-12-06', items: [food('Toast', 120)] }));
  // The week's average and protein count know nothing about a day with no foods.
  expect(await dayNutrients(db, '2026-12-01', '2026-12-07')).toEqual([
    { day: '2026-12-06', calories: 120, protein: 0 },
  ]);
  expect(await pastDays(db, '2026-12-07', 30)).toEqual([
    { day: '2026-12-06', calories: 120, protein: 0, meals: 2, foods: 1, photos: ['dinner.jpg', null] },
    { day: '2026-12-05', calories: 0, protein: 0, meals: 1, foods: 0, photos: ['lunch.jpg'] },
  ]);
});

test('past days come newest first with up to three photos, before the given day', async () => {
  const db = await freshDb();
  const on = (day: string, time: string, photoUri: string | null) =>
    addEntry(db, meal({ day, time, photoUri, items: [food('Meal', 100)] }));
  await on('2026-12-07', '08:00', 'today.jpg');
  await on('2026-12-06', '19:00', 'dinner.jpg');
  await on('2026-12-06', '08:00', null);
  await on('2026-12-06', '12:00', 'lunch.jpg');
  await on('2026-12-06', '21:00', 'late.jpg');
  await on('2026-12-04', '12:00', null);
  const deleted = await on('2026-12-03', '12:00', null);
  await softDelete(db, deleted.id);
  await on('2026-12-01', '12:00', 'old.jpg');

  expect(await pastDays(db, '2026-12-07', 30)).toEqual([
    { day: '2026-12-06', calories: 400, protein: 0, meals: 4, foods: 4, photos: [null, 'lunch.jpg', 'dinner.jpg'] },
    { day: '2026-12-04', calories: 100, protein: 0, meals: 1, foods: 1, photos: [null] },
    { day: '2026-12-01', calories: 100, protein: 0, meals: 1, foods: 1, photos: ['old.jpg'] },
  ]);
  // A page at a time: the next page starts before the last day shown.
  expect((await pastDays(db, '2026-12-07', 2)).map((d) => d.day)).toEqual(['2026-12-06', '2026-12-04']);
});

test('nutrients are stored as numbers SQL can add up, for long histories', async () => {
  const db = await freshDb();
  await addEntry(db, meal());
  const row = await db.getFirstAsync<{ calories: number; protein: number }>(
    'SELECT SUM(calories) AS calories, SUM(protein) AS protein FROM log_item',
  );
  expect(row).toEqual({ calories: 470, protein: 0 });
});

test('recent entries are the latest distinct meals by name', async () => {
  const db = await freshDb();
  await addEntry(db, meal({ name: 'Oats', day: '2026-12-05', time: '08:00' }));
  await addEntry(db, meal({ name: 'Chicken rice bowl', day: '2026-12-06' }));
  await addEntry(db, meal({ name: 'Oats', day: '2026-12-07', time: '08:00' }));
  const recent = await recentEntries(db, '2026-11-30');
  expect(recent.map((e) => `${e.name} ${e.day}`)).toEqual([
    'Oats 2026-12-07',
    'Chicken rice bowl 2026-12-06',
  ]);
});

test('addItem appends the item last and leaves the others alone', async () => {
  const db = await freshDb();
  const added = await addEntry(db, meal());
  await addItem(db, added.id, food('Broccoli', 35, { foodId: '1003', grams: 100, fruitVegGrams: 100 }));
  const read = await getEntry(db, added.id);
  expect(read?.items.map((i) => i.name)).toEqual(['Grilled chicken', 'White rice', 'Broccoli']);
  expect(read?.items[2]).toMatchObject({ foodId: '1003', grams: 100, fruitVegGrams: 100 });
});

test('a food added to a part-eaten meal counts in full, as it was eaten', async () => {
  const db = await freshDb();
  const added = await addEntry(db, meal({ portion: 0.5 }));
  await addItem(db, added.id, food('Banana', 122));
  const read = await getEntry(db, added.id);
  expect(read?.items[2].extra).toBe(true);
  expect(entryTotals(read!).calories).toBeCloseTo((210 + 260) * 0.5 + 122);
});

test('delete and undo mark the entry as changed', async () => {
  const db = await freshDb();
  const added = await addEntry(db, meal());
  const stamp = async () =>
    (await db.getFirstAsync<{ updated_at: string }>('SELECT updated_at FROM log_entry WHERE id = ?', added.id))!.updated_at;
  const before = await stamp();
  await new Promise((resolve) => setTimeout(resolve, 5));
  await softDelete(db, added.id);
  const deleted = await stamp();
  expect(deleted > before).toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await restore(db, added.id);
  expect((await stamp()) > deleted).toBe(true);
});
