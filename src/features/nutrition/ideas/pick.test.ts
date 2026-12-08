import { ZERO } from '../log/totals';
import type { Nutrients, Slot } from '../log/types';
import type { Prefs, Settings } from '../settings';

import { caloriesLeft, fitsPrefs, homeIdeas, ideaSlot, ideasLine, rankIdeas } from './pick';
import type { ReadyRecipe } from './recipe';

function recipe(name: string, changes: Partial<ReadyRecipe> & { kcal?: number; protein?: number } = {}): ReadyRecipe {
  const { kcal = 500, protein = 30, ...rest } = changes;
  return {
    id: name.toLowerCase(),
    name,
    minutes: 20,
    slots: ['dinner'],
    ingredients: [],
    steps: ['Cook.'],
    art: '',
    items: [],
    totals: { calories: kcal, protein, carbs: 40, fat: 15 },
    vegServings: 1,
    kind: 'meat',
    contains: [],
    halal: true,
    ...rest,
  };
}

const targets = { calories: 2300, protein: 140, carbs: 265, fat: 75 };
const proteinFirst: Settings = { mode: 'protein', goal: 'Get stronger', isMinor: false, hasDetails: true, showCalories: true, targets };
const caloriesFirst: Settings = { ...proteinFirst, mode: 'calories', goal: 'Lose some fat', targets: { ...targets, calories: 1850 } };
const justMeals: Settings = { ...proteinFirst, mode: 'meals', showCalories: false };
const none: Prefs = { diet: [], avoid: [] };
const eaten = (calories: number, protein = 0): Nutrients => ({ ...ZERO, calories, protein });
const names = (list: ReadyRecipe[]) => list.map((r) => r.name);

test('the next meal: 8:00 breakfast, 12:00 lunch, 15:30 dinner, 22:00 snack', () => {
  const at = (h: number, m = 0) => ideaSlot(new Date(2026, 11, 7, h, m));
  expect([at(8), at(10, 29), at(10, 30), at(12), at(14, 30), at(15, 30), at(20, 59), at(21), at(22)]).toEqual<Slot[]>([
    'breakfast',
    'breakfast',
    'lunch',
    'lunch',
    'dinner',
    'dinner',
    'dinner',
    'snack',
    'snack',
  ]);
});

test('after midnight, ideas are for a snack until 5', () => {
  const at = (h: number, m = 0) => ideaSlot(new Date(2026, 11, 8, h, m));
  expect([at(0, 30), at(4, 59), at(5)]).toEqual<Slot[]>(['snack', 'snack', 'breakfast']);
});

test('Vegetarian lets in vegan dishes but not fish; Pescatarian lets in fish; Vegan only vegan; Halal drops not-halal', () => {
  const kinds = { meat: recipe('Chili'), fish: recipe('Salmon', { kind: 'fish' }), veg: recipe('Omelette', { kind: 'vegetarian' }), vegan: recipe('Dal', { kind: 'vegan' }) };
  const allowed = (diet: Prefs['diet']) =>
    Object.entries(kinds)
      .filter(([, r]) => fitsPrefs(r, { diet, avoid: [] }))
      .map(([k]) => k);
  expect(allowed([])).toEqual(['meat', 'fish', 'veg', 'vegan']);
  expect(allowed(['Vegetarian'])).toEqual(['veg', 'vegan']);
  expect(allowed(['Pescatarian'])).toEqual(['fish', 'veg', 'vegan']);
  expect(allowed(['Vegan'])).toEqual(['vegan']);
  expect(allowed(['Vegetarian', 'Vegan'])).toEqual(['vegan']);
  expect(fitsPrefs(recipe('Ham', { halal: false }), { diet: ['Halal'], avoid: [] })).toBe(false);
  expect(fitsPrefs(recipe('Chicken'), { diet: ['Halal'], avoid: [] })).toBe(true);
});

test('an avoided allergen drops a recipe whatever else fits', () => {
  const stirFry = recipe('Prawn stir-fry', { kind: 'fish', contains: ['Shellfish', 'Soy'] });
  expect(fitsPrefs(stirFry, { diet: ['Pescatarian'], avoid: [] })).toBe(true);
  expect(fitsPrefs(stirFry, { diet: ['Pescatarian'], avoid: ['Shellfish'] })).toBe(false);
  expect(fitsPrefs(stirFry, { diet: [], avoid: ['Nuts', 'Soy'] })).toBe(false);
});

test('calories left only count where calories show and there is a target', () => {
  expect(caloriesLeft(proteinFirst, eaten(1210))).toBe(1090);
  expect(caloriesLeft(justMeals, eaten(1210))).toBeNull();
  expect(caloriesLeft({ ...proteinFirst, targets: null }, eaten(1210))).toBeNull();
});

test('ranking per mode: protein first, protein per kcal for calories, veg for Just meals', () => {
  const list = [
    recipe('Pasta', { kcal: 700, protein: 25, vegServings: 1 }),
    recipe('Chili', { kcal: 480, protein: 42, vegServings: 3 }),
    recipe('Salad', { kcal: 300, protein: 30, vegServings: 4 }),
  ];
  expect(names(rankIdeas(list, proteinFirst, eaten(0)))).toEqual(['Chili', 'Salad', 'Pasta']);
  expect(names(rankIdeas(list, caloriesFirst, eaten(0)))).toEqual(['Salad', 'Chili', 'Pasta']);
  expect(names(rankIdeas(list, justMeals, eaten(0)))).toEqual(['Salad', 'Chili', 'Pasta']);
});

test('recipes over the calories left come after those that fit', () => {
  const list = [recipe('Big', { kcal: 900, protein: 60 }), recipe('Small', { kcal: 400, protein: 20 })];
  // 2,300 − 1,700 leaves 600: the big one doesn't fit, so it goes last despite its protein.
  expect(names(rankIdeas(list, proteinFirst, eaten(1700)))).toEqual(['Small', 'Big']);
  expect(names(rankIdeas(list, proteinFirst, eaten(0)))).toEqual(['Big', 'Small']);
});

test("home ideas are the top 2 for the slot that fit, with the slot's title", () => {
  const list = [
    recipe('Chili', { protein: 42 }),
    recipe('Salmon', { protein: 37, kind: 'fish' }),
    recipe('Fajitas', { protein: 38 }),
    recipe('Oats', { protein: 10, slots: ['breakfast'] }),
  ];
  const ideas = homeIdeas(list, { slot: 'dinner', settings: proteinFirst, prefs: none, eaten: eaten(1210) });
  expect(ideas).toEqual({ title: 'Ideas for dinner', subtitle: null, recipes: [list[0], list[2]] });
  expect(homeIdeas(list, { slot: 'snack', settings: proteinFirst, prefs: none, eaten: eaten(0) })).toBeNull();
  const snack = recipe('Apple', { slots: ['snack'] });
  expect(homeIdeas([snack], { slot: 'snack', settings: justMeals, prefs: none, eaten: eaten(0) })?.title).toBe('Snack ideas');
});

test('over for the day in calories mode: no home ideas', () => {
  const list = [recipe('Chili', { kcal: 480 }), recipe('Soup', { kcal: 300 })];
  expect(homeIdeas(list, { slot: 'dinner', settings: caloriesFirst, prefs: none, eaten: eaten(2030) })).toBeNull();
  // Just under: only what fits.
  const ideas = homeIdeas(list, { slot: 'dinner', settings: caloriesFirst, prefs: none, eaten: eaten(1500) });
  expect(names(ideas!.recipes)).toEqual(['Soup']);
});

test("Lose some fat reads 'Filling dinners' and 'Vegetarian · under 930 kcal'", () => {
  const list = [recipe('Tofu stir-fry', { kind: 'vegan', kcal: 400 }), recipe('Chili', { kcal: 480 })];
  const ideas = homeIdeas(list, {
    slot: 'dinner',
    settings: caloriesFirst,
    prefs: { diet: ['Vegetarian'], avoid: [] },
    eaten: eaten(920),
  });
  expect(ideas).toEqual({ title: 'Filling dinners', subtitle: 'Vegetarian · under 930 kcal', recipes: [list[0]] });
  expect(homeIdeas(list, { slot: 'dinner', settings: proteinFirst, prefs: { diet: ['Vegan', 'Halal'], avoid: [] }, eaten: eaten(0) })?.subtitle).toBe(
    'Vegan, Halal',
  );
});

test('with nothing fitting prefs there are no ideas, never a fallback', () => {
  const list = [recipe('Chili'), recipe('Prawns', { kind: 'fish', contains: ['Shellfish'] })];
  expect(homeIdeas(list, { slot: 'dinner', settings: proteinFirst, prefs: { diet: ['Vegan'], avoid: [] }, eaten: eaten(0) })).toBeNull();
  expect(homeIdeas(list, { slot: 'dinner', settings: proteinFirst, prefs: { diet: ['Pescatarian'], avoid: ['Shellfish'] }, eaten: eaten(0) })).toBeNull();
});

test("the line under Ideas shows what's left, protein only past the calories, nothing in Just meals", () => {
  expect(ideasLine(proteinFirst, eaten(1210, 88))).toBe('1,090 kcal · 52 g protein left today');
  expect(ideasLine(proteinFirst, eaten(2400, 88))).toBe('52 g protein left today');
  expect(ideasLine(proteinFirst, eaten(2400, 150))).toBeNull();
  expect(ideasLine(justMeals, eaten(1210, 88))).toBeNull();
  expect(ideasLine({ ...proteinFirst, targets: null }, eaten(1210, 88))).toBeNull();
});
