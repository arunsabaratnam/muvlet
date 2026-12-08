import { parse } from 'react-native-svg';

import { getFoodsById } from '../foods/repo';
import type { Slot } from '../log/types';
import type { Diet } from '../settings';
import { shippedFoodsDb } from '../test-utils';

import { FOOD_TAGS } from './food-tags';
import { svgOf } from './plate-art';
import { readyRecipe, type ReadyRecipe } from './recipe';
import { QUICK_PROTEIN } from './quick-protein';
import { RECIPES } from './recipes';

const shipped = shippedFoodsDb;

async function readyAll() {
  const ids = RECIPES.flatMap((recipe) => recipe.ingredients.map((i) => i.foodId));
  const foods = await getFoodsById(shipped(), ids);
  return { foods, ready: RECIPES.map((recipe) => readyRecipe(recipe, foods)) };
}

test('every recipe food is in the food database and has tags', async () => {
  const { foods } = await readyAll();
  for (const recipe of RECIPES) {
    for (const { foodId, name } of recipe.ingredients) {
      expect({ recipe: recipe.name, name, inDatabase: foods.has(foodId), tagged: foodId in FOOD_TAGS }).toEqual({
        recipe: recipe.name,
        name,
        inDatabase: true,
        tagged: true,
      });
    }
  }
});

test('every recipe comes out between 100 and 1,200 kcal with steps and at least one slot', async () => {
  const { ready } = await readyAll();
  expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
  for (const recipe of ready) {
    expect(recipe).not.toBeNull();
    const { name, totals, steps, slots, minutes } = recipe!;
    expect({ name, ok: totals.calories >= 100 && totals.calories <= 1200 }).toEqual({ name, ok: true });
    expect(steps.length).toBeGreaterThan(0);
    expect(slots.length).toBeGreaterThan(0);
    expect(minutes).toBeGreaterThan(0);
  }
});

const SLOTS: Slot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const DIET_KINDS: Record<Diet | 'none', ReadyRecipe['kind'][]> = {
  none: ['meat', 'fish', 'vegetarian', 'vegan'],
  Vegetarian: ['vegetarian', 'vegan'],
  Vegan: ['vegan'],
  Pescatarian: ['fish', 'vegetarian', 'vegan'],
  Halal: ['meat', 'fish', 'vegetarian', 'vegan'],
};

test('each slot has at least 2 recipes for no diet, Vegetarian, Vegan and Pescatarian', async () => {
  const ready = (await readyAll()).ready.filter((r): r is ReadyRecipe => !!r);
  for (const slot of SLOTS) {
    for (const diet of ['none', 'Vegetarian', 'Vegan', 'Pescatarian'] as const) {
      const count = ready.filter((r) => r.slots.includes(slot) && DIET_KINDS[diet].includes(r.kind)).length;
      expect({ slot, diet, enough: count >= 2 }).toEqual({ slot, diet, enough: true });
    }
  }
});

test('vegan recipes contain no dairy or eggs', async () => {
  const ready = (await readyAll()).ready.filter((r): r is ReadyRecipe => !!r);
  for (const recipe of ready.filter((r) => r.kind === 'vegan')) {
    expect({ name: recipe.name, contains: recipe.contains.filter((c) => c === 'Dairy' || c === 'Eggs') }).toEqual({
      name: recipe.name,
      contains: [],
    });
  }
});

test('meat and fish are weighed as the steps use them: raw foods, or named cooked or canned', async () => {
  const { foods } = await readyAll();
  for (const recipe of RECIPES) {
    for (const { foodId, name } of recipe.ingredients) {
      const { kind } = FOOD_TAGS[foodId];
      if (kind !== 'meat' && kind !== 'fish') continue;
      const ok = /\braw\b/i.test(foods.get(foodId)!.name) || /\b(cooked|canned)\b/i.test(name);
      expect({ recipe: recipe.name, name, food: foods.get(foodId)!.name, ok }).toMatchObject({ ok: true });
    }
  }
});

test("every recipe's steps only use what it lists", () => {
  // Cooking in fat counts its fat; a named seasoning is listed (or the step says "season").
  const needs: [RegExp, RegExp][] = [
    [/\b(oil|pan-fry|fry|soften|brown)\b/i, /\b(oil|butter)\b/i],
    [/chili powder/i, /chili powder/i],
  ];
  for (const recipe of RECIPES) {
    const steps = recipe.steps.join(' ');
    const listed = recipe.ingredients.map((i) => i.name).join(' ');
    for (const [word, ingredient] of needs) {
      if (!word.test(steps)) continue;
      expect({ recipe: recipe.name, step: word.source, listed: ingredient.test(listed) }).toMatchObject({ listed: true });
    }
  }
});

test('plant recipes reach High protein: a vegan lunch and dinner, and a vegetarian breakfast', async () => {
  const ready = (await readyAll()).ready.filter((r): r is ReadyRecipe => !!r);
  const high = (slot: Slot, kinds: ReadyRecipe['kind'][]) =>
    ready.some((r) => r.slots.includes(slot) && kinds.includes(r.kind) && r.totals.protein >= 30);
  expect(high('lunch', ['vegan'])).toBe(true);
  expect(high('dinner', ['vegan'])).toBe(true);
  expect(high('breakfast', ['vegetarian', 'vegan'])).toBe(true);
});

test('every drawing parses', () => {
  for (const recipe of RECIPES) {
    expect({ name: recipe.name, parsed: parse(svgOf(recipe.art)) !== null }).toEqual({ name: recipe.name, parsed: true });
  }
});

test('Quick protein foods are in the food database and tagged', async () => {
  const foods = await getFoodsById(shippedFoodsDb(), QUICK_PROTEIN.map((q) => q.foodId));
  for (const { foodId, name } of QUICK_PROTEIN) {
    expect({ name, inDatabase: foods.has(foodId), tagged: foodId in FOOD_TAGS }).toEqual({ name, inDatabase: true, tagged: true });
  }
});

test('the tag table holds together: vegan foods hold no dairy or eggs, shellfish is fish', () => {
  for (const [id, tag] of Object.entries(FOOD_TAGS)) {
    if (tag.kind === 'vegan') expect({ id, contains: (tag.contains ?? []).filter((c) => c === 'Dairy' || c === 'Eggs') }).toEqual({ id, contains: [] });
    if (tag.contains?.includes('Shellfish')) expect({ id, kind: tag.kind }).toEqual({ id, kind: 'fish' });
  }
});
