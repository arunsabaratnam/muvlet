import type { DayNutrients } from '../log/repo';
import type { Targets } from '../settings';

import { barShare, lastWeek } from './week';

const TODAY = '2026-12-07';
const TARGETS: Targets = { calories: 2300, protein: 140, carbs: 265, fat: 75 };

// The canvas week: Tuesday to Sunday, then today so far.
const CANVAS: DayNutrients[] = [
  { day: '2026-12-01', calories: 2180, protein: 120 },
  { day: '2026-12-02', calories: 2410, protein: 141 },
  { day: '2026-12-03', calories: 1950, protein: 118 },
  { day: '2026-12-04', calories: 2260, protein: 145 },
  { day: '2026-12-05', calories: 2620, protein: 126 },
  { day: '2026-12-06', calories: 2240, protein: 142 },
  { day: '2026-12-07', calories: 1210, protein: 88 },
];

const withCalories = { showCalories: true, targets: TARGETS };

test('the week averages and counts protein over the past six days, not today', () => {
  const week = lastWeek(CANVAS, TODAY, withCalories);
  expect(week.metric).toBe('calories');
  expect(week.target).toBe(2300);
  expect(week.days.map((d) => d.label)).toEqual(['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Today']);
  expect(week.days.map((d) => d.value)).toEqual([2180, 2410, 1950, 2260, 2620, 2240, 1210]);
  expect(week.average).toBeCloseTo(13660 / 6);
  expect(week.days.filter((d) => d.hit).map((d) => d.label)).toEqual(['Wed', 'Fri', 'Sun']);
  expect(week.hits).toBe(3);
  expect(week.logged).toBe(6);
  expect(week.days[6].isToday).toBe(true);
});

test('today never counts as a hit, even past the target', () => {
  const rows = [{ day: TODAY, calories: 2400, protein: 160 }];
  const week = lastWeek(rows, TODAY, withCalories);
  expect(week.days[6].hit).toBe(false);
  expect(week.hits).toBe(0);
  expect(week.logged).toBe(0);
  expect(week.average).toBeNull();
});

test('139.6 g counts as hitting 140, as people read it', () => {
  const week = lastWeek([{ day: '2026-12-06', calories: 2000, protein: 139.6 }], TODAY, withCalories);
  expect(week.days[5].hit).toBe(true);
});

test("a day with no meals has no value and doesn't count", () => {
  const rows = CANVAS.filter((d) => d.day !== '2026-12-03');
  const week = lastWeek(rows, TODAY, withCalories);
  expect(week.days[2]).toMatchObject({ label: 'Thu', value: null, hit: false });
  expect(week.logged).toBe(5);
  expect(week.average).toBeCloseTo((13660 - 1950) / 5);
});

test('Just meals measures protein against the protein target', () => {
  const week = lastWeek(CANVAS, TODAY, { showCalories: false, targets: TARGETS });
  expect(week.metric).toBe('protein');
  expect(week.target).toBe(140);
  expect(week.days[0].value).toBe(120);
  expect(week.average).toBeCloseTo((120 + 141 + 118 + 145 + 126 + 142) / 6);
  expect(week.hits).toBe(3);
});

test('no targets: no target line and no hits', () => {
  const week = lastWeek(CANVAS, TODAY, { showCalories: true, targets: null });
  expect(week.target).toBeNull();
  expect(week.hits).toBe(0);
  expect(week.logged).toBe(6);
});

test('bars sit the target at 0.82 and clamp very big days', () => {
  const week = lastWeek(CANVAS, TODAY, withCalories);
  expect(barShare(2300, week)).toBeCloseTo(0.82);
  expect(barShare(2620, week)).toBeCloseTo(0.934, 2);
  expect(barShare(9000, week)).toBe(1);
  expect(barShare(0, week)).toBe(0);
});

test('with no target the biggest day sits at 0.93, and an empty week draws nothing', () => {
  const week = lastWeek(CANVAS, TODAY, { showCalories: true, targets: null });
  expect(barShare(2620, week)).toBeCloseTo(0.93);
  const empty = lastWeek([], TODAY, { showCalories: true, targets: null });
  expect(barShare(0, empty)).toBe(0);
  expect(empty.days.every((d) => d.value === null)).toBe(true);
});
