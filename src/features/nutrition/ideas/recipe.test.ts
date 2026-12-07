import type { FoodBasics } from '../foods/repo';

import { readyRecipe, type Recipe } from './recipe';
import type { FoodTags } from './food-tags';

const foods = new Map<string, FoodBasics>([
  ['chicken', { id: 'chicken', name: 'Chicken breast, roasted', per100g: { calories: 160, protein: 30, carbs: 0, fat: 4 }, fruitVeg: false }],
  ['rice', { id: 'rice', name: 'White rice, cooked', per100g: { calories: 130, protein: 3, carbs: 28, fat: 0 }, fruitVeg: false }],
  ['broccoli', { id: 'broccoli', name: 'Broccoli, raw', per100g: { calories: 40, protein: 3, carbs: 7, fat: 0 }, fruitVeg: true }],
  ['soy', { id: 'soy', name: 'Soy sauce', per100g: { calories: 50, protein: 8, carbs: 5, fat: 0 }, fruitVeg: false }],
  ['yogurt', { id: 'yogurt', name: 'Greek yogurt, plain', per100g: { calories: 100, protein: 10, carbs: 4, fat: 5 }, fruitVeg: false }],
]);

const tags: FoodTags = {
  chicken: { kind: 'meat' },
  rice: { kind: 'vegan' },
  broccoli: { kind: 'vegan' },
  soy: { kind: 'vegan', contains: ['Soy', 'Gluten'] },
  yogurt: { kind: 'vegetarian', contains: ['Dairy'] },
};

const bowl: Recipe = {
  id: 'bowl',
  name: 'Chicken rice bowl',
  minutes: 20,
  slots: ['lunch', 'dinner'],
  ingredients: [
    { foodId: 'chicken', name: 'Chicken breast', grams: 120, label: '1 breast' },
    { foodId: 'rice', name: 'Cooked rice', grams: 150, label: '1 cup' },
    { foodId: 'broccoli', name: 'Broccoli', grams: 160, label: '2 cups' },
    { foodId: 'soy', name: 'Soy sauce', grams: 10, label: '2 tsp' },
  ],
  steps: ['Warm everything.', 'Serve.'],
  art: '<circle cx="50" cy="50" r="46" fill="#FFFFFF"/>',
};

test("a recipe's numbers add up its ingredients, named as the recipe reads", () => {
  const ready = readyRecipe(bowl, foods, tags)!;
  expect(ready.items.map((item) => [item.name, item.grams, item.amountLabel, item.foodId])).toEqual([
    ['Chicken breast', 120, '1 breast', 'chicken'],
    ['Cooked rice', 150, '1 cup', 'rice'],
    ['Broccoli', 160, '2 cups', 'broccoli'],
    ['Soy sauce', 10, '2 tsp', 'soy'],
  ]);
  expect(ready.totals.calories).toBeCloseTo(192 + 195 + 64 + 5);
  expect(ready.totals.protein).toBeCloseTo(36 + 4.5 + 4.8 + 0.8);
  // 160 g of broccoli is two 80 g servings of veg.
  expect(ready.vegServings).toBe(2);
});

test('a recipe is as plant-based as its least plant-based food, and contains what its foods contain', () => {
  expect(readyRecipe(bowl, foods, tags)).toMatchObject({ kind: 'meat', contains: ['Gluten', 'Soy'], halal: true });
  const veggie: Recipe = {
    ...bowl,
    ingredients: [bowl.ingredients[1], { foodId: 'yogurt', name: 'Yogurt', grams: 50, label: '2 tbsp' }],
  };
  expect(readyRecipe(veggie, foods, tags)).toMatchObject({ kind: 'vegetarian', contains: ['Dairy'] });
  const vegan: Recipe = { ...bowl, ingredients: [bowl.ingredients[1], bowl.ingredients[2]] };
  expect(readyRecipe(vegan, foods, tags)).toMatchObject({ kind: 'vegan', contains: [] });
  const notHalal = readyRecipe(bowl, foods, { ...tags, chicken: { kind: 'meat', notHalal: true } });
  expect(notHalal?.halal).toBe(false);
});

test("a recipe with a food the database doesn't have is dropped", () => {
  const missing: Recipe = {
    ...bowl,
    ingredients: [...bowl.ingredients, { foodId: 'gone', name: 'Gone', grams: 10, label: '10 g' }],
  };
  expect(readyRecipe(missing, foods, { ...tags, gone: { kind: 'vegan' } })).toBeNull();
});
