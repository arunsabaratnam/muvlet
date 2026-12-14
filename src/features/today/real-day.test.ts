import { content } from '@/features/workouts/content';
import { schedule, type SessionSummary } from '@/features/workouts/domain/schedule';

import { greeting, previewOf, thisWeek, workoutOf } from './day';
import { nextWorkoutOf, realDay, type NextWorkout } from './real-day';

const MWF = [0, 2, 4];
const B = {
  id: 'wb',
  position: 1,
  name: 'Full body B',
  updatedAt: '2026-11-01T00:00:00.000Z',
  exercises: [
    { id: '1', exerciseId: 'leg-press', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 120 },
    { id: '2', exerciseId: 'close-grip-pulldown', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 120 },
    { id: '3', exerciseId: 'incline-dumbbell-press', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 },
    { id: '4', exerciseId: 'glute-bridge', sets: 3, repsMin: 12, repsMax: 15, restSeconds: 60 },
    { id: '5', exerciseId: 'bicep-curl', sets: 2, repsMin: 10, repsMax: 15, restSeconds: 60 },
    { id: '6', exerciseId: 'triceps-rope-pushdown', sets: 2, repsMin: 10, repsMax: 15, restSeconds: 60 },
  ],
};
const A = { ...B, id: 'wa', position: 0, name: 'Full body A' };
const plan = { id: 'plan', programId: 'full-body-starter', name: 'Full Body Starter', startedAt: '2026-11-01T00:00:00.000Z', reasons: [], workouts: [A, B] };

const monday = new Date(2026, 11, 14, 19);
const tuesday = new Date(2026, 11, 15, 19);
const finishedA = {
  id: 's1',
  userWorkoutId: 'wa',
  userProgramId: 'plan',
  startedAt: new Date(2026, 11, 11, 18).toISOString(),
  finishedAt: new Date(2026, 11, 11, 18, 45).toISOString(),
};

function day(now: Date, sessions: SessionSummary[] = [finishedA], first = false, joinedToday = first) {
  const sched = schedule({ workouts: plan.workouts, userProgramId: 'plan', days: MWF, sessions, now, startedAt: plan.startedAt });
  const next: NextWorkout | null = nextWorkoutOf(plan, sched, content, first);
  return realDay({
    now,
    schedule: sched,
    next,
    doneAt: undefined,
    time: 'Evening',
    points: 250,
    first,
    joinedToday,
    joinedThisWeek: joinedToday,
    daysChosen: MWF,
    workoutTime: content.config.workoutTime,
  });
}

test('a training day: the next workout, with its exercises and minutes', () => {
  const today = day(monday);
  const workout = today.steps.find((s) => s.id === 'workout')!;
  expect(workout.title).toBe('Full body B');
  expect(workout.detail).toBe('6 exercises · 45 min');
  expect(workout.plannedAt).toBe(18 * 60);
  expect(workoutOf(workout)).toMatchObject({ kind: "Today's workout", minutes: 45, progress: '6 exercises · Full Body Starter' });
  expect(workoutOf(workout).focus).toBe('Legs, back, chest and arms');
  expect(previewOf(workout)!.items[0]).toEqual({ name: 'Leg press', detail: '3 × 10–12' });
  expect(previewOf(workout)!.need).toMatch(/^You'll need /);
  expect(today.points).toBe(250);
  expect(today.card).toBeUndefined();
});

test('a rest day has no workout step and the rest card', () => {
  const today = day(tuesday);
  expect(today.steps.find((s) => s.id === 'workout')).toBeUndefined();
  expect(today.card).toBe('rest');
});

test('a first day on a chosen day: Plan built, and the first workout at 2 sets', () => {
  const today = day(monday, [], true);
  expect(today.steps.map((s) => s.id)).toContain('plan');
  const workout = today.steps.find((s) => s.id === 'workout')!;
  expect(workout.first).toBe(true);
  expect(workoutOf(workout).kind).toBe('Your first workout');
  expect(previewOf(workout)!.items[0].detail).toBe('2 × 10–12');
  expect(today.first).toBe(true);
});

test('a first day that isn’t a chosen day offers the next one, today', () => {
  const today = day(tuesday, [], true);
  expect(today.steps.find((s) => s.id === 'workout')).toBeUndefined();
  expect(today.firstOffer).toEqual({ nextDay: 'Wednesday' });
});

test('the week comes from the workouts done', () => {
  const today = day(new Date(2026, 11, 16, 19), [{ ...finishedA, startedAt: new Date(2026, 11, 14, 18).toISOString(), finishedAt: new Date(2026, 11, 14, 18, 45).toISOString() }]);
  expect(today.week.done).toEqual([0]);
  const week = thisWeek(new Date(2026, 11, 16, 19), today.week, today.steps.find((s) => s.id === 'workout'));
  expect(week.days.map((d) => d.state)).toEqual(['done', 'rest', 'planned', 'rest', 'planned', 'rest', 'rest']);
  expect(week.detail).toBe('1 of 3 workouts this week');
});

test('a greeting without a name', () => {
  expect(greeting(new Date(2026, 11, 14, 19), null)).toBe('Good evening');
  expect(greeting(new Date(2026, 11, 14, 9), 'Sam')).toBe('Good morning, Sam');
});

test('a member who joined days ago and hasn’t trained gets a normal day, with the first-workout cap', () => {
  const tuesday = day(new Date(2026, 11, 15, 19), [], true, false);
  expect(tuesday.steps.map((s) => s.id)).not.toContain('plan');
  expect(tuesday.first).toBeUndefined();
  expect(tuesday.firstOffer).toBeUndefined();
  expect(tuesday.card).toBe('rest');
  expect(tuesday.week.first).toBeUndefined();
  const monday = day(new Date(2026, 11, 14, 19), [], true, false);
  const workout = monday.steps.find((s) => s.id === 'workout')!;
  expect(workoutOf(workout).kind).toBe('Your first workout');
  expect(previewOf(workout)!.items[0].detail).toBe('2 × 10–12');
});

test('a tried workout today counts on the week and the streak', () => {
  const friday = new Date(2026, 11, 18, 19);
  const at = (d: number, h = 18) => new Date(2026, 11, d, h).toISOString();
  const sessions: SessionSummary[] = [
    { ...finishedA, id: 'm', startedAt: at(14), finishedAt: at(14, 19) },
    { ...finishedA, id: 'w', userWorkoutId: 'wb', startedAt: at(16), finishedAt: at(16, 19) },
    { ...finishedA, id: 'f', userWorkoutId: null, userProgramId: null, startedAt: at(18, 9), finishedAt: at(18, 10) },
  ];
  const today = day(friday, sessions);
  const week = thisWeek(friday, today.week, today.steps.find((s) => s.id === 'workout'));
  expect(week.days.map((d) => d.state)).toEqual(['done', 'rest', 'done', 'rest', 'done', 'rest', 'rest']);
  expect(week.title).toBe('1-week streak');
  expect(week.detail).toBe('3 of 3 workouts. Week done!');
});

test('once the first workout is done, the first-day offer goes', () => {
  const tuesday = new Date(2026, 11, 15, 19);
  const doneToday = { ...finishedA, id: 't', startedAt: new Date(2026, 11, 15, 10).toISOString(), finishedAt: new Date(2026, 11, 15, 10, 30).toISOString() };
  const today = day(tuesday, [doneToday], false, true);
  expect(today.firstOffer).toBeUndefined();
});
