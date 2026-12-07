/// <reference types="node" />
import type { DatabaseSync } from 'node:sqlite';

import { fraction } from '../../src/features/nutrition/foods/fraction.ts';
import type { Nutrients } from '../../src/features/nutrition/log/types.ts';

export type Row = Record<string, string>;
/** A dataset's CSV files by name (`food`, `food_nutrient`, `food_portion`). */
export type Tables = Record<string, Row[]>;
export type Portion = { label: string; grams: number };

type Source = 'fndds' | 'sr';

/** A food as read from one dataset, before the ones missing a nutrient are dropped. */
export type RawFood = {
  /** FoodData Central id. */
  id: string;
  name: string;
  /** USDA's own wording, kept searchable when `name` is friendlier. */
  description: string;
  source: Source;
  per100g: Partial<Nutrients>;
  fruitVeg: boolean;
  portions: Portion[];
  /** Index of the usual amount in `portions`. */
  defaultPortion: number;
};

export type FoodRecord = Omit<RawFood, 'per100g'> & {
  per100g: Nutrients;
  /** Everyday foods rank first in search, lowest first; null for the rest. */
  rank: number | null;
};

export type CommonFood = { source: Source; description: string; name?: string };

// FNDDS food categories (WWEIA) left out: baby foods, formula, human milk, plain water.
const LEFT_OUT = new Set([
  '9002', '9004', '9006', '9007', '9008', '9010', '9012', '9202', '9204', '9402', '9404', '9602',
  '7702', '7704',
]);

// Fruit and veg count toward "5 a day"; juice (7002–7008), fries (6804) and fried vegetables
// (6430) don't.
function isFruitVeg(category: number) {
  return (
    (category >= 6002 && category <= 6024) ||
    (category >= 6402 && category <= 6420) ||
    [6432, 6489, 6802, 6806].includes(category)
  );
}

// SR Legacy groups people weigh before cooking: poultry, pork, beef, fish, legumes, lamb and
// game, grains and pasta. FNDDS already has these as eaten.
const SR_GROUPS = new Set(['5', '10', '13', '15', '16', '17', '20']);
const RAW = /\b(raw|dry|uncooked)\b/i;

const QUANTITY_NOT_SPECIFIED = 'Quantity not specified';
const HUNDRED_GRAMS: Portion = { label: '100 g', grams: 100 };

const FNDDS_NUTRIENTS: Record<string, keyof Nutrients> = {
  '208': 'calories',
  '203': 'protein',
  '205': 'carbs',
  '204': 'fat',
};
const SR_NUTRIENTS: Record<string, keyof Nutrients> = {
  '1008': 'calories',
  '1003': 'protein',
  '1005': 'carbs',
  '1004': 'fat',
};

function nutrientsBy(rows: Row[], ids: Record<string, keyof Nutrients>) {
  const byFood = new Map<string, Partial<Nutrients>>();
  for (const row of rows) {
    const key = ids[row.nutrient_id];
    if (!key) continue;
    const values = byFood.get(row.fdc_id) ?? {};
    values[key] = Number(row.amount);
    byFood.set(row.fdc_id, values);
  }
  return byFood;
}

function portionsBy(rows: Row[]) {
  const byFood = new Map<string, Row[]>();
  for (const row of rows) {
    const list = byFood.get(row.fdc_id) ?? [];
    list.push(row);
    byFood.set(row.fdc_id, list);
  }
  for (const list of byFood.values()) list.sort((a, b) => Number(a.seq_num) - Number(b.seq_num));
  return byFood;
}

/** Foods as eaten, from FNDDS. */
export function readFndds(tables: Tables): RawFood[] {
  const nutrients = nutrientsBy(tables.food_nutrient, FNDDS_NUTRIENTS);
  const portions = portionsBy(tables.food_portion);

  return tables.food
    .filter((food) => !LEFT_OUT.has(food.food_category_id))
    .map((food) => {
      const rows = portions.get(food.fdc_id) ?? [];
      const usual = Number(
        rows.find((row) => row.portion_description === QUANTITY_NOT_SPECIFIED)?.gram_weight ?? 0,
      );
      const list: Portion[] = rows
        .filter((row) => row.portion_description !== QUANTITY_NOT_SPECIFIED)
        .map((row) => ({ label: row.portion_description, grams: Number(row.gram_weight) }))
        .filter((portion) => portion.grams > 0);

      // The usual amount is what people ate when they didn't say how much.
      let defaultPortion = 0;
      if (usual > 0) {
        const index = list.findIndex((portion) => portion.grams === usual);
        if (index >= 0) defaultPortion = index;
        else list.unshift({ label: '1 serving', grams: usual });
      } else if (!list.length) list.push(HUNDRED_GRAMS);

      return {
        id: food.fdc_id,
        name: food.description.replace(/, NFS$/, ''),
        description: food.description,
        source: 'fndds' as const,
        per100g: nutrients.get(food.fdc_id) ?? {},
        fruitVeg: isFruitVeg(Number(food.food_category_id)),
        portions: list,
        defaultPortion,
      };
    });
}

/** Raw and dry ingredients from SR Legacy, plus the SR foods named in `keep`. */
export function readSrLegacy(tables: Tables, keep: Set<string>): RawFood[] {
  const nutrients = nutrientsBy(tables.food_nutrient, SR_NUTRIENTS);
  const portions = portionsBy(tables.food_portion);

  return tables.food
    .filter(
      (food) =>
        keep.has(food.description) ||
        (SR_GROUPS.has(food.food_category_id) && RAW.test(food.description)),
    )
    .map((food) => {
      const list: Portion[] = (portions.get(food.fdc_id) ?? [])
        .map((row) => ({
          label: `${fraction(Number(row.amount) || 1)} ${row.modifier || row.portion_description}`.trim(),
          grams: Number(row.gram_weight),
        }))
        .filter((portion) => portion.grams > 0);
      return {
        id: food.fdc_id,
        name: food.description,
        description: food.description,
        source: 'sr' as const,
        per100g: nutrients.get(food.fdc_id) ?? {},
        fruitVeg: false,
        portions: list.length ? list : [HUNDRED_GRAMS],
        defaultPortion: 0,
      };
    });
}

const hasAll = (values: Partial<Nutrients>): values is Nutrients =>
  (['calories', 'protein', 'carbs', 'fat'] as const).every((key) =>
    Number.isFinite(values[key]),
  );

/** Every food worth searching, with everyday ones ranked and renamed. */
export function buildFoods(fndds: RawFood[], sr: RawFood[], common: CommonFood[]): FoodRecord[] {
  const foods: FoodRecord[] = [];
  for (const food of [...fndds, ...sr]) {
    if (hasAll(food.per100g)) foods.push({ ...food, per100g: food.per100g, rank: null });
  }
  common.forEach((entry, rank) => {
    const food = foods.find(
      (f) => f.source === entry.source && f.description === entry.description,
    );
    if (!food) throw new Error(`Common food not found: ${entry.description}`);
    food.rank = rank;
    if (entry.name) food.name = entry.name;
  });

  // Two rows with the same name look like a mistake. A food whose name copies another's (an
  // everyday food's friendly name, or a name that lost its ", NFS") keeps USDA's own words.
  const byName = new Map<string, FoodRecord[]>();
  for (const food of foods) {
    const key = food.name.toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), food]);
  }
  for (const twins of byName.values()) {
    if (twins.length < 2) continue;
    const keep = twins.find((f) => f.rank !== null) ?? twins.find((f) => f.name === f.description) ?? twins[0];
    for (const twin of twins) if (twin !== keep) twin.name = twin.description;
  }
  const names = new Set<string>();
  for (const food of foods) {
    const key = food.name.toLowerCase();
    if (names.has(key)) throw new Error(`Two foods are both named ${food.name}`);
    names.add(key);
  }
  return foods;
}

export const FOODS_SCHEMA = `
  CREATE TABLE food (
    key INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    source TEXT NOT NULL,
    calories REAL NOT NULL,
    protein REAL NOT NULL,
    carbs REAL NOT NULL,
    fat REAL NOT NULL,
    fruit_veg INTEGER NOT NULL,
    rank INTEGER,
    default_portion INTEGER NOT NULL
  );
  CREATE TABLE portion (
    food_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    label TEXT NOT NULL,
    grams REAL NOT NULL,
    PRIMARY KEY (food_id, position)
  ) WITHOUT ROWID;
  CREATE VIRTUAL TABLE food_fts USING fts5(
    name, description, content = 'food', content_rowid = 'key', tokenize = 'porter unicode61'
  );
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

/** Writes the read-only food database the app ships with. */
export function writeFoodsDb(sqlite: DatabaseSync, foods: FoodRecord[], meta: Record<string, string>) {
  sqlite.exec(FOODS_SCHEMA);
  sqlite.exec('BEGIN');
  try {
    const food = sqlite.prepare(
      `INSERT INTO food (id, name, description, source, calories, protein, carbs, fat, fruit_veg,
        rank, default_portion) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const portion = sqlite.prepare(
      'INSERT INTO portion (food_id, position, label, grams) VALUES (?, ?, ?, ?)',
    );
    const sorted = [...foods].sort((a, b) => Number(a.id) - Number(b.id));
    for (const f of sorted) {
      const n = f.per100g;
      food.run(f.id, f.name, f.description, f.source, n.calories, n.protein, n.carbs, n.fat,
        f.fruitVeg ? 1 : 0, f.rank, f.defaultPortion);
      f.portions.forEach((p, i) => portion.run(f.id, i, p.label, p.grams));
    }
    const metaRow = sqlite.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
    for (const [key, value] of Object.entries(meta)) metaRow.run(key, value);
    sqlite.exec('INSERT INTO food_fts (rowid, name, description) SELECT key, name, description FROM food');
    sqlite.exec('COMMIT');
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
  sqlite.exec('VACUUM');
}
