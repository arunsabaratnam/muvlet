import type { Db } from '@/lib/db/types';

import { newId } from '../log/repo';
import type { NewEntry, NewItem, Nutrients } from '../log/types';
import { holdsWords } from '../search-text';

/** A meal kept to log again: its whole recipe, and how many servings that makes. */
export type SavedMeal = {
  id: string;
  name: string;
  photoUri: string | null;
  /** Whole servings, at least 1. */
  makes: number;
  /** The ingredients of the whole meal, with their nutrients as they were saved. */
  items: NewItem[];
};

type MealRow = { id: string; name: string; photo_uri: string | null; makes: number };
type ItemRow = {
  meal_id: string;
  food_id: string | null;
  name: string;
  grams: number | null;
  amount_label: string | null;
  per100g: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fruit_veg_grams: number;
};

const MOST_SERVINGS = 50;

const toItem = (row: ItemRow): NewItem => ({
  foodId: row.food_id,
  name: row.name,
  grams: row.grams,
  amountLabel: row.amount_label,
  per100g: row.per100g ? (JSON.parse(row.per100g) as Nutrients) : null,
  nutrients: { calories: row.calories, protein: row.protein, carbs: row.carbs, fat: row.fat },
  fruitVegGrams: row.fruit_veg_grams,
  extra: false,
});

async function withItems(db: Db, rows: MealRow[]): Promise<SavedMeal[]> {
  if (!rows.length) return [];
  const items = await db.getAllAsync<ItemRow>(
    `SELECT * FROM saved_meal_item WHERE meal_id IN (${rows.map(() => '?').join(', ')})
      ORDER BY meal_id, position`,
    ...rows.map((row) => row.id),
  );
  const byMeal = new Map<string, NewItem[]>();
  for (const item of items) byMeal.set(item.meal_id, [...(byMeal.get(item.meal_id) ?? []), toItem(item)]);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    photoUri: row.photo_uri,
    makes: row.makes,
    items: byMeal.get(row.id) ?? [],
  }));
}

/** Saves a new meal, or updates the one with this `id` and replaces its ingredients. */
export async function saveSavedMeal(
  db: Db,
  meal: Omit<SavedMeal, 'id'> & { id?: string },
): Promise<SavedMeal> {
  const id = meal.id ?? newId();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    if (meal.id) {
      await db.runAsync(
        'UPDATE saved_meal SET name = ?, photo_uri = ?, makes = ?, updated_at = ? WHERE id = ?',
        meal.name, meal.photoUri, meal.makes, now, id,
      );
      await db.runAsync('DELETE FROM saved_meal_item WHERE meal_id = ?', id);
    } else {
      await db.runAsync(
        `INSERT INTO saved_meal (id, name, photo_uri, makes, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
        id, meal.name, meal.photoUri, meal.makes, now, now,
      );
    }
    for (const [position, item] of meal.items.entries()) {
      await db.runAsync(
        `INSERT INTO saved_meal_item (id, meal_id, position, food_id, name, grams, amount_label,
          per100g, calories, protein, carbs, fat, fruit_veg_grams)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId(), id, position, item.foodId, item.name, item.grams, item.amountLabel,
        item.per100g ? JSON.stringify(item.per100g) : null,
        item.nutrients.calories, item.nutrients.protein, item.nutrients.carbs, item.nutrients.fat,
        item.fruitVegGrams,
      );
    }
  });
  return { ...meal, id, items: meal.items.map((item) => ({ ...item, extra: false })) };
}

export async function getSavedMeal(db: Db, id: string): Promise<SavedMeal | null> {
  const rows = await db.getAllAsync<MealRow>(
    'SELECT id, name, photo_uri, makes FROM saved_meal WHERE id = ? AND deleted_at IS NULL',
    id,
  );
  return (await withItems(db, rows))[0] ?? null;
}

/** Saved meals whose names hold every word of `query`, newest first. */
export async function listSavedMeals(db: Db, query = '', limit = 20): Promise<SavedMeal[]> {
  // Matched here rather than in SQL, whose lower() leaves accented capitals alone: a person's
  // own meals are few enough to read them all.
  const rows = await db.getAllAsync<MealRow>(
    `SELECT id, name, photo_uri, makes FROM saved_meal
      WHERE deleted_at IS NULL ORDER BY updated_at DESC, rowid DESC`,
  );
  return withItems(db, rows.filter((row) => holdsWords(row.name, query)).slice(0, limit));
}

/** Hides a saved meal. Meals already logged from it keep their own copy. */
export async function deleteSavedMeal(db: Db, id: string) {
  await db.runAsync('UPDATE saved_meal SET deleted_at = ? WHERE id = ?', new Date().toISOString(), id);
}

const divide = (n: Nutrients, by: number): Nutrients => ({
  calories: n.calories / by,
  protein: n.protein / by,
  carbs: n.carbs / by,
  fat: n.fat / by,
});

/** The nutrients of one serving: the whole meal divided by what it makes. */
export function perServing(meal: Pick<SavedMeal, 'items' | 'makes'>): Nutrients {
  const total = meal.items.reduce(
    (sum, item) => ({
      calories: sum.calories + item.nutrients.calories,
      protein: sum.protein + item.nutrients.protein,
      carbs: sum.carbs + item.nutrients.carbs,
      fat: sum.fat + item.nutrients.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
  return divide(total, meal.makes);
}

/** Each ingredient's share of one serving. */
export function servingItems(meal: Pick<SavedMeal, 'items' | 'makes'>): NewItem[] {
  return meal.items.map((item) => ({
    ...item,
    grams: item.grams === null ? null : item.grams / meal.makes,
    nutrients: divide(item.nutrients, meal.makes),
    fruitVegGrams: item.fruitVegGrams / meal.makes,
    extra: false,
  }));
}

/** A log entry for `servings` of a saved meal. */
export function entryForSavedMeal(
  meal: SavedMeal,
  servings: number,
  when: Pick<NewEntry, 'day' | 'slot' | 'time'>,
): NewEntry {
  return {
    ...when,
    name: meal.name,
    photoUri: meal.photoUri,
    savedMealId: meal.id,
    servings,
    portion: 1,
    items: servingItems(meal),
  };
}

/**
 * A logged meal kept as a saved meal of one serving: what was eaten, so foods are scaled by the
 * meal's portion and extras count as logged.
 */
export function mealFromLog(entry: {
  name: string;
  photoUri: string | null;
  portion: number;
  items: NewItem[];
}): Omit<SavedMeal, 'id'> {
  const scale = (item: NewItem, by: number): NewItem => ({
    ...item,
    grams: item.grams === null ? null : item.grams * by,
    nutrients: divide(item.nutrients, 1 / by),
    fruitVegGrams: item.fruitVegGrams * by,
    extra: false,
  });
  return {
    name: entry.name,
    photoUri: entry.photoUri,
    makes: 1,
    items: entry.items.map((item) => scale(item, item.extra ? 1 : entry.portion)),
  };
}

/** True when two meals have the same name and the same foods in the same amounts. */
export function isSameMeal(a: Pick<SavedMeal, 'name' | 'items'>, b: Pick<SavedMeal, 'name' | 'items'>) {
  const key = (item: NewItem) =>
    [item.foodId, item.name, item.grams === null ? null : Math.round(item.grams * 10), Math.round(item.nutrients.calories * 10), Math.round(item.nutrients.protein * 10)].join('|');
  return (
    a.name.trim().toLowerCase() === b.name.trim().toLowerCase() &&
    a.items.length === b.items.length &&
    a.items.every((item, i) => key(item) === key(b.items[i]))
  );
}

/** One whole serving more or fewer, from 1 to 50. */
export function stepMakes(n: number, direction: 1 | -1): number {
  return Math.min(Math.max(Math.round(n) + direction, 1), MOST_SERVINGS);
}
