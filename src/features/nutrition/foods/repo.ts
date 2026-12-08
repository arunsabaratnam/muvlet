import type { Db } from '@/lib/db/types';

import type { Food, FoodHit } from './types';

/** Words spelled differently from USDA's American English, as USDA spells them. */
const SPELLINGS: Record<string, string> = {
  yoghurt: 'yogurt',
  yoghurts: 'yogurts',
  porridge: 'oatmeal',
  courgette: 'zucchini',
  courgettes: 'zucchini',
  aubergine: 'eggplant',
  aubergines: 'eggplant',
  prawn: 'shrimp',
  prawns: 'shrimp',
  crisps: 'chips',
};

/** The words of a query, lowercased and in USDA's spelling, with anything that isn't a letter or digit dropped. */
function words(query: string) {
  return query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => SPELLINGS[w] ?? w);
}

/** "eggs" → "egg": a plural's singular, or null. Not for -ss, -us or -is words ("glass", "hummus"). */
function singular(word: string): string | null {
  return word.length >= 4 && word.endsWith('s') && !/(ss|us|is)$/.test(word) ? word.slice(0, -1) : null;
}

/** A word and its singular (the word again when it has none), for matching whole words. */
const forms = (word: string) => [word, singular(word) ?? word];

/**
 * A word as typed anywhere in what a food is, or its singular as the last word there: "eggs"
 * lifts "Egg, boiled" and "chicken wings" lifts "Chicken wing, roasted", but "peanuts" doesn't
 * lift "Peanut butter", which is butter.
 */
const headForms = (word: string) => [`% ${word} %`, `% ${singular(word) ?? word} `];

/**
 * A query as an FTS5 match: every word must appear, whole or as the start of a word. The table
 * stems words (porter), so "eggs" already matches "egg"; plurals matter in the ranking below.
 * Only letters and digits get through, so nothing typed can break the match syntax.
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

/** Text as " word word ", so whole words can be matched with LIKE '% word %'. */
const asWords = (text: string) => `' ' || lower(replace(replace(replace(replace(replace(replace(replace(
  ${text}, ',', ' '), '(', ' '), ')', ' '), '/', ' '), '-', ' '), '&', ' '), '.', ' ')) || ' '`;

/** A food's name as words. */
const NAME_WORDS = asWords('f.name');

/** What a food is, before its first comma ("Oatmeal" in "Oatmeal, made with milk"), as words. */
const HEAD_WORDS = asWords("substr(f.name, 1, instr(f.name || ',', ',') - 1)");

/**
 * Foods matching `query`, best first: everyday foods that start with it, everyday foods whose
 * names hold its words, other foods that start with it, foods whose names have words starting
 * with it, then foods that matched only on USDA's wording. Foods as eaten come before raw ingredients,
 * unless the query asks for raw, dry or uncooked.
 */
export async function searchFoods(db: Db, query: string, limit = 30): Promise<FoodHit[]> {
  const match = toMatch(query);
  if (!match) return [];
  const list = words(query);
  const startsWith = `${list.join(' ')}%`;
  const raw = list.some((w) => RAW_WORDS.includes(w)) ? 1 : 0;
  // An everyday food ranks up when its own name has every word typed, whole, and either one of
  // them is what it is (before any comma) or what follows the comma is just what was typed:
  // "bread" lifts "White bread" but not "Shrimp, breaded"; "fried egg" and "fried" lift "Egg,
  // fried"; "whey" lifts "Protein powder, whey"; "milk" doesn't lift "Oatmeal, made with milk".
  // Each word counts whole as typed or as its singular, so "eggs" lifts "Egg, boiled".
  const hasWords = list.map(() => `(${NAME_WORDS} LIKE ? OR ${NAME_WORDS} LIKE ?)`).join(' AND ');
  const headHasOne = list.map(() => `${HEAD_WORDS} LIKE ? OR ${HEAD_WORDS} LIKE ?`).join(' OR ');
  const whole = list.flatMap((w) => forms(w).map((form) => `% ${form} %`));
  const head = list.flatMap(headForms);
  const tailIsQuery = `(instr(f.name, ',') > 0 AND ${asWords("trim(substr(f.name, instr(f.name, ',') + 1))")} = ?)`;
  // Any food whose own name has words starting with what's typed (or holds its singular whole,
  // "Split pea soup" for "peas") beats one that matched only on USDA's wording or a stem of it.
  const nameStarts = list.map(() => `(${NAME_WORDS} LIKE ? OR ${NAME_WORDS} LIKE ?)`).join(' AND ');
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
          WHEN f.rank IS NOT NULL AND (${hasWords}) AND (${headHasOne} OR ${tailIsQuery}) THEN 1
          WHEN lower(f.name) LIKE ? THEN 2
          WHEN f.rank IS NOT NULL AND ${hasWords} THEN 3
          WHEN ${nameStarts} THEN 4
          ELSE 5
        END,
        f.rank IS NULL,
        f.rank,
        f.source = 'sr',
        bm25(food_fts, 10.0, 1.0),
        length(f.name)
      LIMIT ?`,
    match,
    raw,
    startsWith,
    ...whole,
    ...head,
    ` ${list.join(' ')} `,
    startsWith,
    ...whole,
    ...list.flatMap((w) => [`% ${w}%`, `% ${singular(w) ?? w} %`]),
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

/** What a recipe needs of a food: its name, nutrients and whether it's fruit or veg. */
export type FoodBasics = Pick<Food, 'id' | 'name' | 'per100g' | 'fruitVeg'>;

/** The foods with these ids, in one read. Ids the database doesn't have are simply missing. */
export async function getFoodsById(db: Db, ids: string[]): Promise<Map<string, FoodBasics>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fruit_veg: number;
  }>(
    `SELECT id, name, calories, protein, carbs, fat, fruit_veg FROM food
      WHERE id IN (${unique.map(() => '?').join(', ')})`,
    ...unique,
  );
  return new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        name: row.name,
        per100g: { calories: row.calories, protein: row.protein, carbs: row.carbs, fat: row.fat },
        fruitVeg: row.fruit_veg === 1,
      },
    ]),
  );
}
