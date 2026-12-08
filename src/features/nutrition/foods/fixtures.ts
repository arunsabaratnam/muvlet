import type { FoodRecord } from '../../../../scripts/foods/build';

type Fixture = Partial<FoodRecord> & Pick<FoodRecord, 'id' | 'name'>;

const food = ({ id, name, ...rest }: Fixture): FoodRecord => ({
  id,
  name,
  description: name,
  source: 'fndds',
  per100g: { calories: 100, protein: 5, carbs: 10, fat: 4 },
  fruitVeg: false,
  rank: null,
  portions: [{ label: '1 serving', grams: 100 }],
  defaultPortion: 0,
  ...rest,
});

/** A small food database for tests, shaped like the real one (see scripts/build-foods.ts). */
export const FIXTURE_FOODS: FoodRecord[] = [
  food({
    id: '1001',
    name: 'Egg, boiled',
    description: 'Egg, whole, boiled or poached',
    rank: 0,
    per100g: { calories: 155, protein: 12.6, carbs: 1.1, fat: 10.6 },
    portions: [
      { label: '1 large', grams: 50 },
      { label: '1 cup, chopped', grams: 136 },
    ],
  }),
  food({ id: '1002', name: 'Egg, creamed' }),
  food({ id: '1003', name: 'Eggplant, cooked', fruitVeg: true }),
  food({
    id: '1004',
    name: 'Banana',
    description: 'Banana, raw',
    rank: 3,
    fruitVeg: true,
    per100g: { calories: 97, protein: 0.7, carbs: 22.7, fat: 0.3 },
    portions: [
      { label: '1 cup', grams: 150 },
      { label: '1 banana', grams: 126 },
    ],
    defaultPortion: 1,
  }),
  food({ id: '1005', name: 'Banana split' }),
  food({
    id: '1006',
    name: 'Chicken breast, roasted',
    description: 'Chicken breast, baked, broiled, or roasted, skin not eaten, from raw',
    rank: 10,
    per100g: { calories: 165, protein: 31, carbs: 0, fat: 3.6 },
    portions: [{ label: '1 breast', grams: 172 }],
  }),
  food({ id: '1007', name: 'White rice, cooked', description: 'Rice, white, cooked, no added fat', rank: 9 }),
  food({ id: '1008', name: 'Rice milk' }),
  food({
    id: '1009',
    name: 'Greek yogurt, plain',
    description: 'Yogurt, Greek, whole milk, plain',
    rank: 5,
    per100g: { calories: 97, protein: 9, carbs: 3.9, fat: 5 },
    portions: [{ label: '1 cup', grams: 227 }],
  }),
  food({ id: '1010', name: 'Macaroni and cheese' }),
  food({ id: '1011', name: 'Crème brûlée' }),
  food({ id: '1012', name: 'White bread', description: 'Bread, white', rank: 16 }),
  food({ id: '1013', name: 'Bread, rye' }),
  food({ id: '1014', name: 'Olive oil', rank: 41 }),
  food({ id: '1018', name: 'Oil, canola' }),
  food({
    id: '1015',
    name: 'French fries',
    description: 'Fast foods, potato, french fried in vegetable oil',
    rank: 56,
  }),
  food({ id: '1016', name: 'Milk, whole', rank: 13 }),
  food({ id: '1017', name: 'Milk' }),
  food({ id: '2003', name: 'Shrimp, breaded and fried', source: 'sr', rank: 62 }),
  food({
    id: '2001',
    name: 'Chicken breast, raw',
    description: 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
    source: 'sr',
    rank: 47,
  }),
  food({
    id: '2002',
    name: 'Chicken, broilers or fryers, thigh, meat only, raw',
    source: 'sr',
  }),
];
