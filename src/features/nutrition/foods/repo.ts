import type { Db } from '@/lib/db/types';

import type { Food, FoodHit } from './types';

/** The words of a query, lowercased, with anything that isn't a letter or digit dropped. */
function words(query: string) {
  return query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/**
 * A query as an FTS5 match: every word must appear, whole or as the start of a word. Only
 * letters and digits get through, so nothing typed can break the match syntax.
 */
export function toMatch(query: string): string | null {
  const list = words(query);
  return list.length ? list.map((w) => `("${w}" OR "${w}"*)`).join(' AND ') : null;
}

type FoodRow = {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fruit_veg: number;
  label: string;
  grams: number;
};

const RAW_WORDS = ['raw', 'dry', 'uncooked'];

/**
 * Foods matching `query`, best first: everyday foods that start with it, other everyday foods,
 * other foods that start with it, then the rest. Foods as eaten come before raw ingredients,
 * unless the query asks for raw, dry or uncooked.
 */
export async function searchFoods(db: Db, query: string, limit = 30): Promise<FoodHit[]> {
  const match = toMatch(query);
  if (!match) return [];
  const list = words(query);
  const startsWith = `${list.join(' ')}%`;
  const raw = list.some((w) => RAW_WORDS.includes(w)) ? 1 : 0;
  const rows = await db.getAllAsync<FoodRow>(
    `SELECT f.id, f.name, f.calories, f.protein, f.carbs, f.fat, f.fruit_veg, p.label, p.grams
      FROM food_fts
      JOIN food f ON f.key = food_fts.rowid
      JOIN portion p ON p.food_id = f.id AND p.position = f.default_portion
      WHERE food_fts MATCH ?
      ORDER BY
        CASE WHEN ? = 1 THEN f.source <> 'sr' ELSE 0 END,
        CASE
          WHEN f.rank IS NOT NULL AND lower(f.name) LIKE ? THEN 0
          WHEN f.rank IS NOT NULL THEN 1
          WHEN lower(f.name) LIKE ? THEN 2
          ELSE 3
        END,
        f.rank,
        f.source = 'sr',
        bm25(food_fts, 10.0, 1.0),
        length(f.name)
      LIMIT ?`,
    match,
    raw,
    startsWith,
    startsWith,
    limit,
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    per100g: { calories: row.calories, protein: row.protein, carbs: row.carbs, fat: row.fat },
    fruitVeg: row.fruit_veg === 1,
    portion: { label: row.label, grams: row.grams },
  }));
}

/** One food with its portions, or null if the database has no such food. */
export async function getFood(db: Db, id: string): Promise<Food | null> {
  const row = await db.getFirstAsync<{
    id: string;
    name: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fruit_veg: number;
    default_portion: number;
  }>(
    'SELECT id, name, calories, protein, carbs, fat, fruit_veg, default_portion FROM food WHERE id = ?',
    id,
  );
  if (!row) return null;
  const portions = await db.getAllAsync<{ label: string; grams: number }>(
    'SELECT label, grams FROM portion WHERE food_id = ? ORDER BY position',
    id,
  );
  return {
    id: row.id,
    name: row.name,
    per100g: { calories: row.calories, protein: row.protein, carbs: row.carbs, fat: row.fat },
    fruitVeg: row.fruit_veg === 1,
    portions,
    defaultPortion: row.default_portion,
  };
}
