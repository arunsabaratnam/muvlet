/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';

import { wrapSqlite } from '@/lib/db/test-db';

import { writeFoodsDb } from '../../../../scripts/foods/build';

import { shippedFoodsDb } from '../test-utils';

import { FIXTURE_FOODS } from './fixtures';
import { getFood, getFoodsById, searchFoods, toMatch } from './repo';

function foodsDb() {
  const sqlite = new DatabaseSync(':memory:');
  writeFoodsDb(sqlite, FIXTURE_FOODS, { version: 'test' });
  return wrapSqlite(sqlite);
}

const names = async (query: string) => (await searchFoods(foodsDb(), query)).map((hit) => hit.name);

test('a query becomes a safe full-text match, word by word', () => {
  expect(toMatch('  Greek  yogurt! ')).toBe('("greek" OR "greek"*) AND ("yogurt" OR "yogurt"*)');
  expect(toMatch('🍌')).toBeNull();
  // A few spellings become USDA's.
  expect(toMatch('yoghurt')).toBe('("yogurt" OR "yogurt"*)');
  expect(toMatch('   ')).toBeNull();
});

test('egg puts the common boiled egg first', async () => {
  expect((await names('egg'))[0]).toBe('Egg, boiled');
});

test('bananas finds Banana', async () => {
  expect(await names('bananas')).toContain('Banana');
});

test('rice puts common white rice before rice milk', async () => {
  expect(await names('rice')).toEqual(['White rice, cooked', 'Rice milk']);
});

test('bread puts breads before breaded shrimp', async () => {
  expect(await names('bread')).toEqual(['White bread', 'Bread, rye', 'Shrimp, breaded and fried']);
});

test("oil puts olive oil first; a food that only mentions oil in USDA's words comes last", async () => {
  expect(await names('oil')).toEqual(['Olive oil', 'Oil, canola', 'French fries']);
});

test('milk puts milks before foods that only say milk in their USDA description', async () => {
  const found = await names('milk');
  expect(found.slice(0, 2)).toEqual(['Milk, whole', 'Milk']);
  expect(found.indexOf('Greek yogurt, plain')).toBeGreaterThan(found.indexOf('Rice milk'));
});

test('a single letter brings up foods whose names start with it before ones that merely contain it', async () => {
  const found = await names('b');
  expect(found[0]).toBe('Banana');
  expect(found.indexOf('Egg, boiled')).toBeGreaterThan(found.indexOf('Bread, rye'));
});

test('chicken breast puts cooked before raw, and chicken breast raw puts raw first', async () => {
  expect((await names('chicken breast'))[0]).toBe('Chicken breast, roasted');
  expect((await names('chicken breast raw'))[0]).toBe('Chicken breast, raw');
});

test("quotes, stars, ampersands, accents and emoji don't break search", async () => {
  for (const query of ['"egg*', 'mac & cheese', '(rice', 'AND', '-', '🍌']) {
    await expect(searchFoods(foodsDb(), query)).resolves.toBeDefined();
  }
  expect(await names('mac & cheese')).toEqual(['Macaroni and cheese']);
  expect(await names('creme')).toEqual(['Crème brûlée']);
});

test('a blank query finds nothing', async () => {
  expect(await names('  ')).toEqual([]);
});

test('each hit carries its usual amount', async () => {
  const [banana] = await searchFoods(foodsDb(), 'banana');
  expect(banana).toEqual({
    id: '1004',
    name: 'Banana',
    per100g: { calories: 97, protein: 0.7, carbs: 22.7, fat: 0.3 },
    fruitVeg: true,
    portion: { label: '1 banana', grams: 126 },
  });
});

test('getFood gives portions in order and the usual one', async () => {
  const banana = await getFood(foodsDb(), '1004');
  expect(banana).toEqual({
    id: '1004',
    name: 'Banana',
    per100g: { calories: 97, protein: 0.7, carbs: 22.7, fat: 0.3 },
    fruitVeg: true,
    portions: [
      { label: '1 cup', grams: 150 },
      { label: '1 banana', grams: 126 },
    ],
    defaultPortion: 1,
  });
  expect(await getFood(foodsDb(), 'nope')).toBeNull();
});

test('foods by id come back in one read, missing ones left out', async () => {
  const foods = await getFoodsById(foodsDb(), ['1001', 'nope', '1001']);
  expect([...foods.keys()]).toEqual(['1001']);
  expect(foods.get('1001')).toEqual({
    id: '1001',
    name: 'Egg, boiled',
    per100g: { calories: 155, protein: 12.6, carbs: 1.1, fat: 10.6 },
    fruitVeg: false,
  });
  expect((await getFoodsById(foodsDb(), [])).size).toBe(0);
});

test('milk lists foods named Milk before foods that only add milk', async () => {
  const names = (await searchFoods(shippedFoodsDb(), 'milk')).map((hit) => hit.name);
  const oatmeal = names.indexOf('Oatmeal, made with milk');
  const milks = names.filter((name) => /^milk\b/i.test(name)).map((name) => names.indexOf(name));
  expect(milks.length).toBeGreaterThan(3);
  if (oatmeal !== -1) expect(Math.max(...milks)).toBeLessThan(oatmeal);
  // Everyday foods whose own names hold the word still lead.
  expect((await searchFoods(shippedFoodsDb(), 'rice'))[0].name).toBe('White rice, cooked');
  expect((await searchFoods(shippedFoodsDb(), 'oil'))[0].name).toBe('Olive oil');
});

test('everyday foods still lead in natural word order and when the query is what follows the comma', async () => {
  const first = async (query: string) => (await searchFoods(shippedFoodsDb(), query))[0].name;
  expect(await first('fried egg')).toBe('Egg, fried');
  expect(await first('fried')).toBe('Egg, fried');
  expect(await first('baked')).toBe('Potato, baked');
  expect(await first('baked potato')).toBe('Potato, baked');
  expect(await first('frozen')).toBe('Cheese pizza, frozen');
  expect(await first('whey')).toBe('Protein powder, whey');
  expect(await first('milk')).toMatch(/^Milk/);
  expect(await first('rice')).toBe('White rice, cooked');
  expect(await first('bread')).toBe('Whole-wheat bread');
  expect(await first('oil')).toBe('Olive oil');
  expect(await first('chicken')).toBe('Chicken breast, roasted');
});

describe('plurals, spellings and everyday foods', () => {
  const top = async (query: string, n = 3) =>
    (await searchFoods(shippedFoodsDb(), query)).slice(0, n).map((hit) => hit.name);

  test('eggs finds the everyday eggs, plural or not', async () => {
    const eggs = await top('eggs');
    expect(eggs[0]).toMatch(/^Eggs?\b/);
    expect(eggs).toContain('Egg, boiled');
  });

  test('two words with a plural: boiled eggs and chicken wings lead with them', async () => {
    expect((await top('boiled eggs'))[0]).toBe('Egg, boiled');
    expect((await top('chicken wings'))[0]).toBe('Chicken wing, roasted');
  });

  test('peas lists every pea food before any peanut or peach one', async () => {
    const names = (await searchFoods(shippedFoodsDb(), 'peas', 200)).map((hit) => hit.name.toLowerCase());
    const other = names.findIndex((name) => /peanut|peach/.test(name));
    const lastPea = names.findLastIndex((name) => /\bpeas?\b/.test(name));
    expect(lastPea).toBeGreaterThan(0);
    if (other !== -1) expect(other).toBeGreaterThan(lastPea);
  });

  test('British spellings find what USDA calls them', async () => {
    expect(await top('yoghurt')).toContain('Greek yogurt, plain');
    expect((await top('porridge'))[0]).toMatch(/^Oatmeal/);
    expect((await top('crisps'))[0]).toBe('Potato chips');
  });

  test('toast, steak, salad, chips and chicken thigh lead with an everyday one', async () => {
    expect((await top('toast'))[0]).toMatch(/^Toast, /);
    expect((await top('steak'))[0]).toBe('Steak, cooked');
    expect((await top('salad'))[0]).toBe('Green salad, no dressing');
    expect((await top('chips'))[0]).toBe('Potato chips');
    expect((await top('chicken thigh'))[0]).toBe('Chicken thigh, roasted');
  });

  test("a plural's singular lifts an everyday food only when it's what the food is", async () => {
    // "Peanut butter" is butter, "Olive oil" is oil, "Green beans" are beans.
    expect((await top('peanuts'))[0]).toMatch(/^Peanuts\b/);
    expect((await top('olives'))[0]).toMatch(/^Olives\b/);
    expect((await top('greens'))[0]).toMatch(/^Greens\b/);
  });

  test('chicken lists the everyday cuts first', async () => {
    expect(await top('chicken', 4)).toEqual([
      'Chicken breast, roasted',
      'Chicken breast, fried',
      'Chicken thigh, roasted',
      'Chicken wing, roasted',
    ]);
  });
});
