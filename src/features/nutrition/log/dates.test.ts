import { slotFor } from './dates';
import type { Slot } from './types';

test('the meal by the clock: late night is a snack until 5, then breakfast, lunch, snack, dinner, snack', () => {
  const at = (h: number, m = 0) => slotFor(new Date(2026, 11, 8, h, m));
  expect([at(0, 30), at(4, 59), at(5), at(10, 29), at(10, 30), at(14, 30), at(17), at(21)]).toEqual<Slot[]>([
    'snack',
    'snack',
    'breakfast',
    'breakfast',
    'lunch',
    'snack',
    'dinner',
    'snack',
  ]);
});
