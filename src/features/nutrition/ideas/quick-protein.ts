import type { Ingredient, Recipe } from './recipe';

/** Foods that add protein with no cooking, for Ideas' Quick protein. Tagged in food-tags.ts. */
export const QUICK_PROTEIN: Ingredient[] = [
  { foodId: '2705422', name: 'Greek yogurt', grams: 245, label: '1 cup' },
  { foodId: '2706311', name: 'Tuna', grams: 115, label: '1 can' },
  { foodId: '2705747', name: 'Cottage cheese', grams: 105, label: '½ cup' },
  { foodId: '2707154', name: 'Boiled eggs', grams: 100, label: '2 eggs' },
  { foodId: '2707436', name: 'Edamame', grams: 160, label: '1 cup' },
  { foodId: '172448', name: 'Tofu', grams: 100, label: '100 g' },
];

/** A quick food as a one-ingredient recipe, so it's worked out and filtered like one. */
export function quickRecipe(food: Ingredient): Recipe {
  return {
    id: `quick-${food.foodId}`,
    name: food.name,
    minutes: 0,
    slots: [],
    ingredients: [food],
    steps: [],
    art: '',
  };
}
