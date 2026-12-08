import { dayTotals, entryTotals, itemNutrients, left, ZERO } from './totals';
import type { LogEntry, LogItem, Nutrients } from './types';

const n = (calories: number, protein = 0, carbs = 0, fat = 0): Nutrients => ({
  calories,
  protein,
  carbs,
  fat,
});

function item(nutrients: Nutrients, changes: Partial<LogItem> = {}): LogItem {
  return {
    id: 'i',
    entryId: 'e',
    foodId: null,
    name: 'food',
    grams: null,
    amountLabel: null,
    per100g: null,
    nutrients,
    fruitVegGrams: 0,
    extra: false,
    ...changes,
  };
}

function entry(items: LogItem[], changes: Partial<LogEntry> = {}): LogEntry {
  return {
    id: 'e',
    day: '2026-12-07',
    slot: 'lunch',
    time: '12:40',
    name: 'Lunch',
    photoUri: null,
    savedMealId: null,
    servings: null,
    portion: 1,
    items,
    ...changes,
  };
}

test('grams scale per-100 g values', () => {
  expect(itemNutrients(n(165, 31, 0, 3.6), 130)).toEqual({
    calories: 214.5,
    protein: 40.3,
    carbs: 0,
    fat: expect.closeTo(4.68, 5),
  });
});

test('a meal adds up its items', () => {
  expect(entryTotals(entry([item(n(210, 36)), item(n(260, 5, 56))]))).toEqual(n(470, 41, 56, 0));
});

test('half a portion halves the meal but not its extras', () => {
  const meal = entry([item(n(400, 40)), item(n(80, 5), { extra: true })], { portion: 0.5 });
  expect(entryTotals(meal)).toEqual(n(280, 25));
});

test('servings multiply a saved meal', () => {
  const chili = entry([item(n(470, 42, 40, 16))], { servings: 0.5, savedMealId: 's' });
  expect(entryTotals(chili)).toEqual(n(235, 21, 20, 8));
});

test('fruit and veg: 160 g makes 2 servings, scaled like the meal', () => {
  const salad = entry([item(n(50), { fruitVegGrams: 160 })]);
  expect(dayTotals([salad]).fruitVegServings).toBe(2);
  expect(dayTotals([{ ...salad, portion: 0.5 }]).fruitVegServings).toBe(1);
});

test('a day adds up its meals', () => {
  const totals = dayTotals([entry([item(n(390, 24))]), entry([item(n(240, 20))])]);
  expect(totals).toMatchObject(n(630, 44));
  expect(dayTotals([])).toEqual({ ...ZERO, fruitVegServings: 0 });
});

test('left goes negative when over, and is null without a target', () => {
  const target = { calories: 1850, protein: 120, carbs: null, fat: null };
  expect(left(target, n(2030, 97))).toEqual({ calories: -180, protein: 23, carbs: null, fat: null });
});
