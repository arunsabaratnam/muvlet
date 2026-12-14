import { mondayIndex, toMondayFirst, toSundayFirst } from './weekdays';

test('converts Sunday-first days to Monday-first and back', () => {
  for (let day = 0; day < 7; day++) expect(toSundayFirst(toMondayFirst(day))).toBe(day);
  expect(toMondayFirst(0)).toBe(6); // Sunday
  expect(toMondayFirst(1)).toBe(0); // Monday
  expect(toSundayFirst(6)).toBe(0);
});

test('gives a date its Monday-first index', () => {
  expect(mondayIndex(new Date(2026, 11, 14))).toBe(0); // Monday 14 Dec 2026
  expect(mondayIndex(new Date(2026, 11, 20))).toBe(6); // Sunday
});
