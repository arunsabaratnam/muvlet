import { shortDate, shortDay } from './history';
import { mockWorkouts, prsFrom, weeksOf } from './workouts';

// A Sunday. The history's last three weeks are PSUSLS., PSU.L.. and PSUSLS., oldest first.
const now = new Date(2026, 11, 6, 18, 0);

test('sample workouts follow the 16-week history, newest first', () => {
  const workouts = mockWorkouts(now);

  expect(workouts.map((workout) => workout.day)).toEqual([
    '2026-12-04',
    '2026-12-02',
    '2026-11-30',
    '2026-11-27',
    '2026-11-25',
    '2026-11-23',
    '2026-11-20',
    '2026-11-18',
    '2026-11-16',
  ]);
  expect(workouts[0]).toEqual({
    day: '2026-12-04',
    kind: 'legs',
    title: 'Legs Day A',
    minutes: 45,
    exercises: 5,
    pr: { exercise: 'Goblet squat', short: 'Goblet squat', value: '30 lb × 12' },
  });
  expect(workouts[6].pr).toBeUndefined();
});

test('workouts group into weeks, labelled across months', () => {
  expect(weeksOf(mockWorkouts(now), now).map((week) => [week.label, week.workouts.length])).toEqual(
    [
      ['This week', 3],
      ['Nov 23 to 29', 3],
      ['Nov 16 to 22', 3],
    ],
  );

  const later = new Date(2026, 11, 13, 9, 0);
  expect(weeksOf(mockWorkouts(later), later).map((week) => week.label)).toEqual([
    'This week',
    'Nov 30 to Dec 6',
    'Nov 23 to 29',
  ]);
  expect(weeksOf([], now)).toEqual([]);
});

test('PRs come from the workouts that set them, newest first', () => {
  expect(prsFrom(mockWorkouts(now)).map((pr) => [pr.exercise, pr.day])).toEqual([
    ['Goblet squat', '2026-12-04'],
    ['Lat pulldown', '2026-12-02'],
    ['Dumbbell bench press', '2026-11-30'],
    ['Leg press', '2026-11-27'],
    ['Seated cable row', '2026-11-25'],
    ['Seated shoulder press', '2026-11-23'],
  ]);
});

test('days read the way people say them', () => {
  expect(shortDay('2026-11-30')).toBe('Mon, Nov 30');
  expect(shortDate('2026-12-04')).toBe('Dec 4');
});
