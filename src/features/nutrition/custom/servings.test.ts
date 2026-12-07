import { servingsLabel, stepServings } from './servings';

test('servings go ¼, ½, 1, then in halves, and never below ¼ or above 20', () => {
  expect(stepServings(1, 1)).toBe(1.5);
  expect(stepServings(1.5, 1)).toBe(2);
  expect(stepServings(1, -1)).toBe(0.5);
  expect(stepServings(0.5, -1)).toBe(0.25);
  expect(stepServings(0.25, -1)).toBe(0.25);
  expect(stepServings(0.25, 1)).toBe(0.5);
  expect(stepServings(0.5, 1)).toBe(1);
  expect(stepServings(2, -1)).toBe(1.5);
  expect(stepServings(20, 1)).toBe(20);
});

test('the amount reads in the label\'s own words, with grams when known', () => {
  expect(servingsLabel(1, '1 bar', 60)).toBe('1 bar (60 g)');
  expect(servingsLabel(2, '1 bar', 60)).toBe('2 bars (120 g)');
  expect(servingsLabel(0.5, '1 serving', null)).toBe('½ serving');
});
