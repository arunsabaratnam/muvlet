import { DEFAULT_ANSWERS, type Answers } from '@/features/onboarding/answers';

import { content } from '../content';
import { profileOf } from './profile';
import { reasonText } from './reasons';
import { recommend } from './recommend';

const SUN_FIRST: Record<number, number[]> = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] };
const KIT = {
  gym: { place: 'Gym', equipment: ['Dumbbells', 'Barbell', 'Bench', 'Machines', 'Cables'] },
  dumbbells: { place: 'Home', equipment: ['Dumbbells', 'Bench'] },
  none: { place: 'Home', equipment: ['Just my body'] },
} as const;

const pick = (kit: keyof typeof KIT, days: number, change: Partial<Answers> = {}) =>
  recommend(
    profileOf({ ...DEFAULT_ANSWERS, ...KIT[kit], equipment: [...KIT[kit].equipment], days: SUN_FIRST[days], experience: 'Tried it a few times', ...change }, content),
    content,
  );

test.each([
  ['gym', 2, 'full-body-starter'],
  ['gym', 3, 'full-body-starter'],
  ['gym', 4, 'upper-lower'],
  ['gym', 5, 'five-day-builder'],
  ['dumbbells', 3, 'full-body-home'],
  ['dumbbells', 4, 'upper-lower-home'],
  ['dumbbells', 5, 'upper-lower-home'],
  ['none', 3, 'bodyweight-basics'],
  ['none', 4, 'bodyweight-basics'],
  ['none', 5, 'bodyweight-basics'],
] as const)('%s on %i days gets %s', (kit, days, id) => {
  expect(pick(kit, days).program.id).toBe(id);
});

test('a gym beginner who wants confidence gets the machines', () => {
  const result = pick('gym', 3, { experience: 'Never lifted', goal: 'Feel confident at the gym' });
  expect(result.program.id).toBe('machine-starter');
  expect(result.reasons[1]).toEqual({ code: 'confidence' });
});

test('a beginner on 5 days at the gym gets Upper and Lower, taking turns', () => {
  expect(pick('gym', 5, { experience: 'Never lifted' }).program.id).toBe('upper-lower');
});

test('the first reason is the days; a limit is the second', () => {
  expect(pick('gym', 3, { limits: ['Knees'] }).reasons).toEqual([
    { code: 'days', days: 3 },
    { code: 'limit', area: 'Knees' },
  ]);
});

test('without a limit, a beginner hears about simple moves; otherwise about their kit', () => {
  expect(pick('gym', 3, { experience: 'Never lifted' }).reasons[1]).toEqual({ code: 'new-to-lifting' });
  expect(pick('dumbbells', 3).reasons[1]).toEqual({ code: 'kit-dumbbells' });
  expect(pick('none', 3).reasons[1]).toEqual({ code: 'kit-bodyweight' });
  expect(pick('gym', 3).reasons[1]).toEqual({ code: 'kit-gym' });
});

test('reasons read as short lines that name the answer', () => {
  const full = content.program('full-body-starter')!;
  expect(reasonText({ code: 'days', days: 3 }, full)).toBe('Every muscle twice a week on your 3 days');
  expect(reasonText({ code: 'limit', area: 'Knees' }, full)).toBe('Easy on your knees');
  expect(reasonText({ code: 'limit', area: 'Lower back' }, full)).toBe('Easy on your lower back');
  expect(reasonText({ code: 'days', days: 4 }, content.program('upper-lower')!)).toBe(
    'Upper and lower body, each twice a week on your 4 days',
  );
  expect(reasonText({ code: 'days', days: 5 }, content.program('upper-lower')!)).toBe(
    '4 workouts that take turns over your 5 days',
  );
  expect(reasonText({ code: 'days', days: 5 }, content.program('five-day-builder')!)).toBe(
    'A workout for each of your 5 days',
  );
});

test('the limit reason is only given when the plan really avoids that area', () => {
  // Bodyweight Basics squats and lunges load the knees, so "Easy on your knees" would be false.
  expect(pick('none', 3, { limits: ['Knees'] }).reasons[1].code).not.toBe('limit');
  expect(pick('dumbbells', 3, { limits: ['Shoulders'] }).reasons[1].code).not.toBe('limit');
  // With two limits, the reason names the one the plan avoids.
  expect(pick('gym', 3, { limits: ['Shoulders', 'Knees'] }).reasons[1]).toEqual({ code: 'limit', area: 'Knees' });
});
