/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';

import type { Settings } from '../settings';

import { foodItem, handGuide, leavesLine, portionTiles, scaleLabel } from './portions';
import type { Food } from './types';

describe('scaleLabel', () => {
  test.each([
    ['1 cup', 0.5, '½ cup'],
    ['1 cup', 1.5, '1½ cups'],
    ['1 banana', 1.5, '1½ bananas'],
    ['1 slice', 1.5, '1½ slices'],
    ['1 sandwich', 1.5, '1½ sandwiches'],
    ['1 patty', 1.5, '1½ patties'],
    ['1 medium', 1.5, '1½ medium'],
    ['1 fl oz', 1.5, '1½ fl oz'],
    ['1 cup, chopped', 1.5, '1½ cups, chopped'],
    ['½ breast, bone and skin removed', 0.5, '¼ breast, bone and skin removed'],
    ['1 serving', 0.5, '½ serving'],
    ['100 g', 1.5, '150 g'],
    ['2 slices', 0.5, '1 slice'],
    ['NLEA serving', 0.5, '½ × NLEA serving'],
    ['1 5.3 oz container', 1.5, '1½ 5.3 oz container'],
    ['1 small/regular fillet', 1.5, '1½ small/regular fillet'],
    ['1 double cheeseburger', 1.5, '1½ double cheeseburger'],
    ['1 hot dog bun', 1.5, '1½ hot dog bun'],
    ['1 potato, any size', 1.5, '1½ potatoes, any size'],
    ['1 tomato', 1.5, '1½ tomatoes'],
    ['1 glass', 1.5, '1½ glasses'],
    ['2 glasses', 0.5, '1 glass'],
    ['1 cup (8 fl oz)', 1.5, '1½ cups (8 fl oz)'],
    ['1 cup', 1, '1 cup'],
  ])('%s × %s is %s', (label, factor, expected) => {
    expect(scaleLabel(label, factor)).toBe(expected);
  });
});

const banana: Food = {
  id: '1004',
  name: 'Banana',
  per100g: { calories: 97, protein: 0.7, carbs: 22.7, fat: 0.3 },
  fruitVeg: true,
  portions: [
    { label: '1 cup', grams: 150 },
    { label: '1 banana', grams: 126 },
  ],
  defaultPortion: 1,
};

test('tiles are half, one and one and a half of the usual amount', () => {
  expect(portionTiles(banana)).toEqual([
    { label: '½ banana', grams: 63 },
    { label: '1 banana', grams: 126 },
    { label: '1½ bananas', grams: 189 },
  ]);
});

test.each([
  ['½ cup', 'about a cupped hand'],
  ['¼ cup', 'about a cupped hand'],
  ['1 cup', 'about the size of your fist'],
  ['1 cup, chopped', 'about the size of your fist'],
  ['1 tablespoon', 'about the size of your thumb'],
  ['1 tbsp', 'about the size of your thumb'],
  ['1 teaspoon', 'about a fingertip'],
  ['1½ cups', null],
  ['1 banana', null],
])('the hand guide for %s is %s', (label, guide) => {
  expect(handGuide(label)).toBe(guide);
});

test('a food item keeps its nutrients per 100 g, a snapshot for the amount, and fruit & veg grams', () => {
  expect(foodItem(banana, 126, '1 banana')).toEqual({
    foodId: '1004',
    name: 'Banana',
    grams: 126,
    amountLabel: '1 banana',
    per100g: banana.per100g,
    nutrients: {
      calories: expect.closeTo(122.22),
      protein: expect.closeTo(0.882),
      carbs: expect.closeTo(28.602),
      fat: expect.closeTo(0.378),
    },
    fruitVegGrams: 126,
    extra: false,
  });
  expect(foodItem({ ...banana, fruitVeg: false }, 100, '100 g').fruitVegGrams).toBe(0);
});

describe('leavesLine', () => {
  const settings: Settings = {
    mode: 'protein',
    goal: 'Get stronger',
    isMinor: false,
    hasDetails: true,
    showCalories: true,
    targets: { calories: 2000, protein: 140, carbs: 220, fat: 65 },
  };
  const eaten = { calories: 910, protein: 88, carbs: 100, fat: 30 };
  const yogurt = { calories: 170, protein: 23, carbs: 9, fat: 4.5 };

  test('says what calories and protein are left after adding', () => {
    expect(leavesLine(settings, eaten, yogurt, true)).toBe('Leaves 920 kcal · 29 g protein for today');
  });

  test('drops protein once it is covered', () => {
    expect(leavesLine(settings, { ...eaten, protein: 130 }, yogurt, true)).toBe('Leaves 920 kcal for today');
  });

  test('says calmly when calories go past the target', () => {
    expect(leavesLine(settings, { ...eaten, calories: 1950 }, yogurt, true)).toBe(
      "Goes 120 kcal past today's target",
    );
  });

  test('Just meals talks only about protein, and says nothing once it is covered', () => {
    const meals = { ...settings, mode: 'meals' as const, showCalories: false };
    expect(leavesLine(meals, eaten, yogurt, true)).toBe('Leaves 29 g protein for today');
    expect(leavesLine(meals, { ...eaten, protein: 130 }, yogurt, true)).toBeNull();
  });

  test('no targets, no line', () => {
    expect(leavesLine({ ...settings, targets: null }, eaten, yogurt, true)).toBeNull();
  });

  test('another day is that day', () => {
    expect(leavesLine(settings, eaten, yogurt, false)).toBe('Leaves 920 kcal · 29 g protein for that day');
    expect(leavesLine(settings, { ...eaten, calories: 1950 }, yogurt, false)).toBe(
      "Goes 120 kcal past that day's target",
    );
  });
});

test('every usual amount in the real food database scales without mangling its words', () => {
  const sqlite = new DatabaseSync('assets/foods/foods-fdc-2024-2.db', { readOnly: true });
  const labels = sqlite
    .prepare('SELECT p.label FROM food f JOIN portion p ON p.food_id = f.id AND p.position = f.default_portion')
    .all()
    .map((row) => (row as { label: string }).label);
  sqlite.close();
  expect(labels.length).toBeGreaterThan(6000);
  for (const label of labels) {
    const scaled = scaleLabel(label, 1.5);
    // A number never gets an "s" ("5.3s oz"), and a unit of several words or a slash is left alone.
    expect(scaled).not.toMatch(/\d(?:\.\d+)?s\b/);
    const unit = label.replace(/^[\d.¼⅓½⅔¾]+\s+/, '').split(/[,(]/)[0];
    if (/[\s/\d]/.test(unit.trim())) expect(scaled.endsWith(label.replace(/^[\d.¼⅓½⅔¾]+\s+/, ''))).toBe(true);
  }
});
