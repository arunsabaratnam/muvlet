import { migrate } from '@/lib/db/migrate';
import { createTestDb } from '@/lib/db/test-db';

import { customItem, getCustomFood, saveCustomFood, searchCustomFoods, type CustomFood } from './custom-foods';

async function freshDb() {
  const db = await createTestDb();
  await migrate(db);
  return db;
}

const bar: Omit<CustomFood, 'id'> = {
  name: 'Peanut butter protein bar',
  servingLabel: '1 bar',
  servingGrams: 60,
  perServing: { calories: 240, protein: 20, carbs: 22, fat: 8 },
  photoUri: 'label.jpg',
};

test('a saved food comes back, and saving again updates it', async () => {
  const db = await freshDb();
  const saved = await saveCustomFood(db, bar);
  expect(await getCustomFood(db, saved.id)).toEqual(saved);
  await saveCustomFood(db, { ...saved, perServing: { ...bar.perServing, calories: 250 } });
  expect((await getCustomFood(db, saved.id))?.perServing.calories).toBe(250);
  expect(await searchCustomFoods(db, 'bar')).toHaveLength(1);
});

test('search finds saved foods by every word, in any order', async () => {
  const db = await freshDb();
  await saveCustomFood(db, bar);
  await saveCustomFood(db, { ...bar, name: 'Oat cookie' });
  expect((await searchCustomFoods(db, 'bar protein')).map((f) => f.name)).toEqual(['Peanut butter protein bar']);
  expect(await searchCustomFoods(db, 'bar cookie')).toEqual([]);
  expect(await searchCustomFoods(db, '  ')).toEqual([]);
});

test('a saved food logs as servings, with grams and per-100 g values when its serving weight is known', () => {
  const food = { ...bar, id: 'abc' };
  expect(customItem(food, 2, 'abc')).toEqual({
    foodId: 'custom:abc',
    name: 'Peanut butter protein bar',
    grams: 120,
    amountLabel: '2 bars (120 g)',
    per100g: { calories: 400, protein: expect.closeTo(33.33), carbs: expect.closeTo(36.67), fat: expect.closeTo(13.33) },
    nutrients: { calories: 480, protein: 40, carbs: 44, fat: 16 },
    fruitVegGrams: 0,
    extra: false,
  });
  const unweighed = customItem({ ...food, servingGrams: null, servingLabel: '1 serving' }, 0.5, null);
  expect(unweighed).toMatchObject({ foodId: null, grams: null, per100g: null, amountLabel: '½ serving' });
  expect(unweighed.nutrients.calories).toBe(120);
});

test('search finds saved foods whatever their accents and capitals', async () => {
  const db = await freshDb();
  await saveCustomFood(db, { ...bar, name: 'Éclair au café' });
  for (const query of ['éclair', 'eclair', 'ÉCLAIR', 'cafe']) {
    expect((await searchCustomFoods(db, query)).map((f) => f.name)).toEqual(['Éclair au café']);
  }
});
