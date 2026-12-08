import type { Db } from '@/lib/db/types';

import { newId } from '../log/repo';
import type { NewItem, Nutrients } from '../log/types';
import { holdsWords } from '../search-text';

import { servingsLabel } from './servings';

/** A food saved from a nutrition label: its values for one serving. */
export type CustomFood = {
  id: string;
  name: string;
  /** "1 bar", "1 serving". */
  servingLabel: string;
  servingGrams: number | null;
  perServing: Nutrients;
  /** The label photo's stored name. */
  photoUri: string | null;
};

type CustomFoodRow = {
  id: string;
  name: string;
  serving_label: string;
  serving_grams: number | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  photo_uri: string | null;
};

const toFood = (row: CustomFoodRow): CustomFood => ({
  id: row.id,
  name: row.name,
  servingLabel: row.serving_label,
  servingGrams: row.serving_grams,
  perServing: { calories: row.calories, protein: row.protein, carbs: row.carbs, fat: row.fat },
  photoUri: row.photo_uri,
});

const COLUMNS = 'id, name, serving_label, serving_grams, calories, protein, carbs, fat, photo_uri';

/** Saves a new food, or updates the one with this `id`. */
export async function saveCustomFood(
  db: Db,
  food: Omit<CustomFood, 'id'> & { id?: string },
): Promise<CustomFood> {
  const now = new Date().toISOString();
  const n = food.perServing;
  if (food.id) {
    await db.runAsync(
      `UPDATE custom_food SET name = ?, serving_label = ?, serving_grams = ?, calories = ?, protein = ?,
        carbs = ?, fat = ?, photo_uri = ?, updated_at = ? WHERE id = ?`,
      food.name, food.servingLabel, food.servingGrams, n.calories, n.protein, n.carbs, n.fat,
      food.photoUri, now, food.id,
    );
    return { ...food, id: food.id };
  }
  const id = newId();
  await db.runAsync(
    `INSERT INTO custom_food (${COLUMNS}, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, food.name, food.servingLabel, food.servingGrams, n.calories, n.protein, n.carbs, n.fat,
    food.photoUri, now, now,
  );
  return { ...food, id };
}

export async function getCustomFood(db: Db, id: string): Promise<CustomFood | null> {
  const row = await db.getFirstAsync<CustomFoodRow>(
    `SELECT ${COLUMNS} FROM custom_food WHERE id = ? AND deleted_at IS NULL`,
    id,
  );
  return row ? toFood(row) : null;
}

/** Saved foods whose names hold every word typed, in any order, most recently saved first. */
export async function searchCustomFoods(db: Db, query: string, limit = 10): Promise<CustomFood[]> {
  if (!query.trim()) return [];
  // Matched here rather than in SQL, whose lower() leaves accented capitals alone: a person's
  // own foods are few enough to read them all.
  const rows = await db.getAllAsync<CustomFoodRow>(
    `SELECT ${COLUMNS} FROM custom_food WHERE deleted_at IS NULL ORDER BY updated_at DESC`,
  );
  return rows.filter((row) => holdsWords(row.name, query)).slice(0, limit).map(toFood);
}

const times = (n: Nutrients, by: number): Nutrients => ({
  calories: n.calories * by,
  protein: n.protein * by,
  carbs: n.carbs * by,
  fat: n.fat * by,
});

/** An item for `servings` of a saved food (`id` null when it wasn't saved). */
export function customItem(food: CustomFood, servings: number, id: string | null): NewItem {
  const grams = food.servingGrams ? food.servingGrams * servings : null;
  return {
    foodId: id ? `custom:${id}` : null,
    name: food.name,
    grams,
    amountLabel: servingsLabel(servings, food.servingLabel, food.servingGrams),
    per100g: food.servingGrams ? times(food.perServing, 100 / food.servingGrams) : null,
    nutrients: times(food.perServing, servings),
    fruitVegGrams: 0,
    extra: false,
  };
}
