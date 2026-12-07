import { foodItem } from '../foods/portions';
import type { FoodBasics } from '../foods/repo';
import { FRUIT_VEG_SERVING_GRAMS, ZERO } from '../log/totals';
import type { NewItem, Nutrients, Slot } from '../log/types';
import { AVOIDS, type Avoid } from '../settings';

import { FOOD_TAGS, type FoodTags, type Kind } from './food-tags';

/** A food in a recipe, named and measured as the recipe reads: "Salmon fillet", "150 g". */
export type Ingredient = { foodId: string; name: string; grams: number; label: string };

/** An authored recipe for one person. */
export type Recipe = {
  id: string;
  name: string;
  minutes: number;
  /** The meals it suits. */
  slots: Slot[];
  ingredients: Ingredient[];
  steps: string[];
  /** Its plate drawing: SVG shapes in a 100 × 100 box. */
  art: string;
};

/** A recipe with its numbers worked out from the food database, and its diet from its foods. */
export type ReadyRecipe = Recipe & {
  items: NewItem[];
  totals: Nutrients;
  /** Whole 80 g servings of fruit and veg. */
  vegServings: number;
  kind: Kind;
  contains: Avoid[];
  halal: boolean;
};

const PLANT_ORDER: Kind[] = ['meat', 'fish', 'vegetarian', 'vegan'];

/**
 * The recipe's items and numbers from `foods`, or null if the database lacks any of its foods
 * (a recipe is never shown with part of its numbers).
 */
export function readyRecipe(
  recipe: Recipe,
  foods: Map<string, FoodBasics>,
  tags: FoodTags = FOOD_TAGS,
): ReadyRecipe | null {
  if (recipe.ingredients.some((i) => !foods.has(i.foodId) || !tags[i.foodId])) return null;

  const items = recipe.ingredients.map((i) => ({
    ...foodItem(foods.get(i.foodId)!, i.grams, i.label),
    name: i.name,
  }));
  const totals = items.reduce<Nutrients>(
    (sum, item) => ({
      calories: sum.calories + item.nutrients.calories,
      protein: sum.protein + item.nutrients.protein,
      carbs: sum.carbs + item.nutrients.carbs,
      fat: sum.fat + item.nutrients.fat,
    }),
    { ...ZERO },
  );
  const vegGrams = items.reduce((sum, item) => sum + item.fruitVegGrams, 0);
  const foodTags = recipe.ingredients.map((i) => tags[i.foodId]);
  // As plant-based as its least plant-based food.
  const kind = PLANT_ORDER[Math.min(...foodTags.map((t) => PLANT_ORDER.indexOf(t.kind)))];
  const held = new Set(foodTags.flatMap((t) => t.contains ?? []));

  return {
    ...recipe,
    items,
    totals,
    vegServings: Math.floor(vegGrams / FRUIT_VEG_SERVING_GRAMS),
    kind,
    contains: AVOIDS.filter((a) => held.has(a)),
    halal: !foodTags.some((t) => t.notHalal),
  };
}
