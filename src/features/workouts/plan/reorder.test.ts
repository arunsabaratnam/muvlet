import { dropIndex } from './reorder';

test('a drag lands on the nearest row, never past the ends', () => {
  expect(dropIndex(0, 3, 30, 65)).toBe(0);
  expect(dropIndex(0, 3, 40, 65)).toBe(1);
  expect(dropIndex(0, 3, 140, 65)).toBe(2);
  expect(dropIndex(0, 3, 900, 65)).toBe(2);
  expect(dropIndex(2, 3, -900, 65)).toBe(0);
  expect(dropIndex(1, 3, -70, 65)).toBe(0);
});
