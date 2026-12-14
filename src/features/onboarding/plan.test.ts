import { DEFAULT_ANSWERS, type Answers } from './answers';
import { foodTargets, planWeek, withCommas } from './plan';

function targetsFor(changes: Partial<Answers>) {
  return foodTargets({ ...DEFAULT_ANSWERS, sex: 'Male', ...changes });
}

test('calories follow the goal, and protein the weight', () => {
  expect(targetsFor({ goal: 'Lose some fat' }).calories).toBe(2150);
  expect(targetsFor({ goal: 'Get stronger' }).calories).toBe(2700);
  expect(targetsFor({ goal: 'Feel fitter and healthier', sex: 'Female' }).calories).toBe(2300);
  expect(targetsFor({}).protein).toBe(125);
});

test('more training days raise calories', () => {
  expect(targetsFor({ days: [1, 2, 4, 5] }).calories!).toBeGreaterThan(targetsFor({ days: [1, 3, 5] }).calories!);
});

test('under-18s get protein but no calorie target', () => {
  const targets = targetsFor({ age: 16, goal: 'Lose some fat' });
  expect(targets.calories).toBeUndefined();
  expect(targets.protein).toBe(125);
  expect(targetsFor({ age: 18, goal: 'Lose some fat' }).calories).toBeDefined();
});

test('skipping About you leaves out the food targets', () => {
  expect(targetsFor({ skippedAbout: true })).toEqual({});
});

test('the week, Monday first: workouts take turns on the chosen days, other days blank', () => {
  // Chosen days are Sunday-first, as onboarding saves them.
  expect(planWeek([1, 3, 5], ['A', 'B'])).toEqual([
    { kind: 'workout', label: 'A' },
    { kind: 'rest', label: '' },
    { kind: 'workout', label: 'B' },
    { kind: 'rest', label: '' },
    { kind: 'workout', label: 'A' },
    { kind: 'rest', label: '' },
    { kind: 'rest', label: '' },
  ]);
  // Sunday is last in the week, and picked out of order.
  expect(planWeek([0, 6], ['Push', 'Pull', 'Legs']).map((d) => d.label)).toEqual(['', '', '', '', '', 'Push', 'Pull']);
});

test('big numbers get commas', () => {
  expect(withCommas(950)).toBe('950');
  expect(withCommas(2400)).toBe('2,400');
});
