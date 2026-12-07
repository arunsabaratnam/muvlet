/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';

import { buildFoods, readFndds, readSrLegacy, writeFoodsDb, type Tables } from './build';

/** Four nutrient rows for one food, with the given ids for kcal, protein, carbs and fat. */
function nutrients(fdcId: string, ids: string[], values: (number | null)[]) {
  return ids.flatMap((id, i) =>
    values[i] === null ? [] : [{ fdc_id: fdcId, nutrient_id: id, amount: String(values[i]) }],
  );
}
const FNDDS_IDS = ['208', '203', '205', '204'];
const SR_IDS = ['1008', '1003', '1005', '1004'];

const fnddsFood = (fdc_id: string, description: string, food_category_id: string) => ({
  fdc_id,
  description,
  food_category_id,
});

const fndds: Tables = {
  food: [
    fnddsFood('1', 'Banana, raw', '6004'),
    fnddsFood('2', 'Rice, cooked, NFS', '4002'),
    fnddsFood('3', 'Baby food: apples', '9004'),
    fnddsFood('4', 'Water, tap', '7702'),
    fnddsFood('5', 'Orange juice', '7002'),
    fnddsFood('6', 'French fries', '6804'),
    fnddsFood('7', 'Mystery stew', '3002'),
    fnddsFood('8', 'Broth', '3804'),
    fnddsFood('9', 'Infant formula', '9402'),
  ],
  food_nutrient: [
    ...nutrients('1', FNDDS_IDS, [97, 0.74, 22.71, 0.28]),
    ...nutrients('2', FNDDS_IDS, [130, 2.7, 28, 0.3]),
    ...nutrients('5', FNDDS_IDS, [45, 0.7, 10, 0.2]),
    ...nutrients('6', FNDDS_IDS, [312, 3.4, 41, 15]),
    ...nutrients('7', FNDDS_IDS, [100, 5, 10, null]),
    ...nutrients('8', FNDDS_IDS, [5, 0.5, 0.4, 0.2]),
  ],
  food_portion: [
    { fdc_id: '1', seq_num: '1', portion_description: '1 cup', gram_weight: '150' },
    { fdc_id: '1', seq_num: '2', portion_description: 'Quantity not specified', gram_weight: '126' },
    { fdc_id: '1', seq_num: '3', portion_description: '1 banana', gram_weight: '126' },
    { fdc_id: '2', seq_num: '2', portion_description: 'Quantity not specified', gram_weight: '200' },
    { fdc_id: '2', seq_num: '1', portion_description: '1 cup', gram_weight: '158' },
    { fdc_id: '2', seq_num: '3', portion_description: '1 grain', gram_weight: '0' },
  ],
};

const sr: Tables = {
  food: [
    fnddsFood('101', 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw', '5'),
    fnddsFood('102', 'Chicken, broilers or fryers, breast, meat only, cooked, roasted', '5'),
    fnddsFood('103', 'Rice, white, long-grain, regular, raw, enriched', '20'),
    fnddsFood('104', 'Bananas, raw', '9'),
    fnddsFood('105', 'Tofu, fried', '16'),
    fnddsFood('106', 'Strawberry-flavoured oats, prepared', '20'),
  ],
  food_nutrient: [
    ...nutrients('101', SR_IDS, [120, 22.5, 0, 2.6]),
    ...nutrients('102', SR_IDS, [165, 31, 0, 3.6]),
    ...nutrients('103', SR_IDS, [365, 7.1, 80, 0.7]),
    ...nutrients('104', SR_IDS, [89, 1.1, 22.8, 0.3]),
    ...nutrients('105', SR_IDS, [270, 17, 10, 20]),
    ...nutrients('106', SR_IDS, [380, 10, 70, 6]),
  ],
  food_portion: [
    { fdc_id: '101', seq_num: '2', amount: '1', modifier: 'cup, chopped or diced', gram_weight: '140' },
    { fdc_id: '101', seq_num: '1', amount: '0.5', modifier: 'breast, bone and skin removed', gram_weight: '118' },
  ],
};

const byId = <T extends { id: string }>(foods: T[], id: string) => foods.find((f) => f.id === id);

describe('FNDDS', () => {
  const foods = readFndds(fndds);

  test('foods get four nutrients per 100 g and lose NFS from their names', () => {
    expect(byId(foods, '1')?.per100g).toEqual({ calories: 97, protein: 0.74, carbs: 22.71, fat: 0.28 });
    expect(byId(foods, '2')?.name).toBe('Rice, cooked');
    expect(byId(foods, '2')?.description).toBe('Rice, cooked, NFS');
  });

  test('the usual amount is the portion matching Quantity not specified', () => {
    const banana = byId(foods, '1')!;
    expect(banana.portions).toEqual([
      { label: '1 cup', grams: 150 },
      { label: '1 banana', grams: 126 },
    ]);
    expect(banana.defaultPortion).toBe(1);
  });

  test('with no matching portion, a 1 serving portion of that weight comes first', () => {
    const rice = byId(foods, '2')!;
    expect(rice.portions).toEqual([
      { label: '1 serving', grams: 200 },
      { label: '1 cup', grams: 158 },
    ]);
    expect(rice.defaultPortion).toBe(0);
  });

  test('no portions at all means 100 g', () => {
    const broth = byId(foods, '8')!;
    expect(broth.portions).toEqual([{ label: '100 g', grams: 100 }]);
    expect(broth.defaultPortion).toBe(0);
  });

  test('baby foods, formula and water are left out', () => {
    expect(foods.map((f) => f.id)).not.toEqual(expect.arrayContaining(['3']));
    expect(byId(foods, '4')).toBeUndefined();
    expect(byId(foods, '9')).toBeUndefined();
  });

  test("fruit and veg follow the food category; juice and fries don't count", () => {
    expect(byId(foods, '1')?.fruitVeg).toBe(true);
    expect(byId(foods, '5')?.fruitVeg).toBe(false);
    expect(byId(foods, '6')?.fruitVeg).toBe(false);
    expect(byId(foods, '2')?.fruitVeg).toBe(false);
  });
});

describe('SR Legacy', () => {
  test('only raw, dry or uncooked ingredients from the chosen groups, plus the ones asked for', () => {
    const foods = readSrLegacy(sr, new Set(['Tofu, fried']));
    expect(foods.map((f) => f.id).sort()).toEqual(['101', '103', '105']);
  });

  test('amounts read as fractions, in USDA order', () => {
    const chicken = byId(readSrLegacy(sr, new Set()), '101')!;
    expect(chicken.portions).toEqual([
      { label: '½ breast, bone and skin removed', grams: 118 },
      { label: '1 cup, chopped or diced', grams: 140 },
    ]);
    expect(chicken.defaultPortion).toBe(0);
    expect(chicken.per100g).toEqual({ calories: 120, protein: 22.5, carbs: 0, fat: 2.6 });
    expect(chicken.fruitVeg).toBe(false);
    expect(byId(readSrLegacy(sr, new Set()), '103')?.portions).toEqual([{ label: '100 g', grams: 100 }]);
  });
});

describe('buildFoods', () => {
  const common = [
    { source: 'sr' as const, description: 'Tofu, fried' },
    { source: 'fndds' as const, description: 'Banana, raw', name: 'Banana' },
  ];
  const foods = buildFoods(readFndds(fndds), readSrLegacy(sr, new Set(['Tofu, fried'])), common);

  test('a food missing a nutrient is dropped', () => {
    expect(byId(foods, '7')).toBeUndefined();
    expect(byId(foods, '1')).toBeDefined();
  });

  test('common foods get their rank and friendly name', () => {
    expect(byId(foods, '105')).toMatchObject({ rank: 0, name: 'Tofu, fried' });
    expect(byId(foods, '1')).toMatchObject({ rank: 1, name: 'Banana', description: 'Banana, raw' });
    expect(byId(foods, '2')?.rank).toBeNull();
  });

  test('a common food that matches nothing stops the build', () => {
    expect(() =>
      buildFoods(readFndds(fndds), [], [{ source: 'fndds', description: 'Unicorn steak' }]),
    ).toThrow('Common food not found: Unicorn steak');
  });
});

describe('writeFoodsDb', () => {
  const foods = buildFoods(readFndds(fndds), readSrLegacy(sr, new Set()), [
    { source: 'fndds', description: 'Banana, raw', name: 'Banana' },
  ]);
  const sqlite = new DatabaseSync(':memory:');
  writeFoodsDb(sqlite, foods, { version: 'test' });
  const find = (match: string) =>
    sqlite
      .prepare(
        'SELECT f.name FROM food_fts JOIN food f ON f.rowid = food_fts.rowid WHERE food_fts MATCH ? ORDER BY f.name',
      )
      .all(match)
      .map((row) => (row as { name: string }).name);

  test('full-text search finds Banana for bananas', () => {
    expect(find('bananas')).toEqual(['Banana']);
  });

  test('renamed foods are still found by their USDA words', () => {
    expect(find('raw')).toEqual(expect.arrayContaining(['Banana']));
  });

  test('portions and the usual one are stored in order', () => {
    const rows = sqlite
      .prepare("SELECT label, grams FROM portion WHERE food_id = '1' ORDER BY position")
      .all();
    expect(rows).toEqual([
      { label: '1 cup', grams: 150 },
      { label: '1 banana', grams: 126 },
    ]);
    expect(sqlite.prepare("SELECT default_portion, fruit_veg, rank FROM food WHERE id = '1'").get()).toEqual({
      default_portion: 1,
      fruit_veg: 1,
      rank: 0,
    });
    expect(sqlite.prepare("SELECT value FROM meta WHERE key = 'version'").get()).toEqual({ value: 'test' });
  });
});

describe('names', () => {
  const twins: Tables = {
    food: [
      fnddsFood('31', 'Butter, NFS', '8002'),
      fnddsFood('32', 'Butter, stick', '8002'),
      fnddsFood('33', 'Popsicle', '5806'),
      fnddsFood('34', 'Popsicle, NFS', '5806'),
    ],
    food_nutrient: ['31', '32', '33', '34'].flatMap((id) => nutrients(id, FNDDS_IDS, [700, 1, 0, 80])),
    food_portion: [],
  };

  test('two foods never share a name: the one that would copy another keeps USDA\'s words', () => {
    const foods = buildFoods(readFndds(twins), [], [
      { source: 'fndds', description: 'Butter, stick', name: 'Butter' },
    ]);
    expect(foods.map((f) => f.name).sort()).toEqual(['Butter', 'Butter, NFS', 'Popsicle', 'Popsicle, NFS']);
  });
});
