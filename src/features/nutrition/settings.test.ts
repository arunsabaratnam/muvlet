import { DEFAULT_ANSWERS, type Answers } from '@/features/onboarding/answers';

import { deriveSettings, readOverrides } from './settings';

function answers(changes: Partial<Answers>): Answers {
  return { ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, ...changes };
}

test('Get stronger leads with protein, with all four targets', () => {
  const settings = deriveSettings(answers({ goal: 'Get stronger' }), {});
  expect(settings.mode).toBe('protein');
  expect(settings.showCalories).toBe(true);
  expect(settings.hasDetails).toBe(true);
  // 2,700 kcal and 125 g protein from the plan; fat is 30% of calories; carbs are the rest.
  expect(settings.targets).toEqual({ calories: 2700, protein: 125, fat: 90, carbs: 350 });
});

test('Lose some fat leads with calories', () => {
  const settings = deriveSettings(answers({ goal: 'Lose some fat' }), {});
  expect(settings.mode).toBe('calories');
  expect(settings.targets?.calories).toBe(2150);
});

test('the other goals use Just meals and hide calories', () => {
  for (const goal of ['Feel fitter and healthier', 'Feel confident at the gym'] as const) {
    const settings = deriveSettings(answers({ goal }), {});
    expect(settings.mode).toBe('meals');
    expect(settings.showCalories).toBe(false);
  }
});

test('a 16-year-old is always in Just meals with no calorie target', () => {
  const settings = deriveSettings(answers({ goal: 'Lose some fat', age: 16 }), {
    showFirst: 'calories',
    targets: { calories: 1500 },
  });
  expect(settings.isMinor).toBe(true);
  expect(settings.mode).toBe('meals');
  expect(settings.showCalories).toBe(false);
  expect(settings.targets).toEqual({ calories: null, protein: 125, carbs: null, fat: null });
});

test('skipping About you means no targets, and with no age known, Just meals', () => {
  const settings = deriveSettings(answers({ goal: 'Lose some fat', skippedAbout: true }), {});
  expect(settings.mode).toBe('meals');
  expect(settings.hasDetails).toBe(false);
  expect(settings.targets).toBeNull();
});

test('no answers at all means Just meals with no targets: the age is unknown', () => {
  const settings = deriveSettings(null, {});
  expect(settings.mode).toBe('meals');
  expect(settings.showCalories).toBe(false);
  expect(settings.goal).toBeNull();
  expect(settings.targets).toBeNull();
  expect(settings.isMinor).toBe(false);
});

test('an override changes what shows first', () => {
  expect(deriveSettings(answers({ goal: 'Get stronger' }), { showFirst: 'meals' }).mode).toBe(
    'meals',
  );
  expect(
    deriveSettings(answers({ goal: 'Feel confident at the gym' }), { showFirst: 'calories' }).mode,
  ).toBe('calories');
});

test('edited calories and protein carry through to fat and carbs', () => {
  const settings = deriveSettings(answers({ goal: 'Get stronger' }), {
    targets: { calories: 2300, protein: 140 },
  });
  expect(settings.targets).toEqual({ calories: 2300, protein: 140, fat: 75, carbs: 265 });
});

test('carbs never go below 0 when protein and fat fill the calories', () => {
  const settings = deriveSettings(answers({ goal: 'Get stronger' }), {
    targets: { calories: 1000, protein: 200 },
  });
  expect(settings.targets).toEqual({ calories: 1000, protein: 200, fat: 35, carbs: 0 });
});

test('edited fat and carbs are kept as typed', () => {
  const settings = deriveSettings(answers({ goal: 'Get stronger' }), {
    targets: { fat: 60, carbs: 300 },
  });
  expect(settings.targets).toEqual({ calories: 2700, protein: 125, fat: 60, carbs: 300 });
});

test('details only count once About you is answered, not from the starting defaults', () => {
  const settings = deriveSettings(answers({ goal: 'Get stronger', aboutDone: false }), {});
  expect(settings.hasDetails).toBe(false);
  expect(settings.targets).toBeNull();
  expect(settings.mode).toBe('meals');
});

test('a goal this version does not know falls back to protein first', () => {
  const unknown = answers({ goal: 'Run a marathon' as never });
  expect(deriveSettings(unknown, {}).mode).toBe('protein');
});

test('saved overrides keep only what this version understands', () => {
  expect(readOverrides(null)).toEqual({});
  expect(
    readOverrides({ showFirst: 'party', targets: { calories: 'lots', protein: 140, fat: -3, carbs: Infinity } }),
  ).toEqual({ targets: { protein: 140 } });
  expect(readOverrides({ showFirst: 'meals', targets: { calories: 2300 } })).toEqual({
    showFirst: 'meals',
    targets: { calories: 2300 },
  });
});
