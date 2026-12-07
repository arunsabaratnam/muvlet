import type { Nutrients } from '../log/types';

/** An amount of a food: "1 cup", 150 g. */
export type Portion = { label: string; grams: number };

/** A food from the database, with its portions. */
export type Food = {
  id: string;
  name: string;
  per100g: Nutrients;
  /** Counts toward the day's fruit and veg. */
  fruitVeg: boolean;
  portions: Portion[];
  /** Index of the usual amount in `portions`. */
  defaultPortion: number;
};

/** A search result: enough for a row, with the food's usual amount. */
export type FoodHit = Pick<Food, 'id' | 'name' | 'per100g' | 'fruitVeg'> & { portion: Portion };
