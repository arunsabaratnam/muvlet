import { workoutPoints } from './points';
import { schedule, type SessionSummary } from './schedule';

// CI runs in UTC; a fixed local zone makes the midnight and week-boundary cases real. Node
// applies a change to TZ at once, and nothing above creates a date.
process.env.TZ = 'America/Toronto';

const A = { id: 'wa', position: 0, name: 'Full body A' };
const B = { id: 'wb', position: 1, name: 'Full body B' };
const MWF = [0, 2, 4];

/** A finished session on a local date and time. */
let n = 0;
function session(workout: string | null, y: number, m: number, d: number, h = 18, program: string | null = 'plan'): SessionSummary {
  const start = new Date(y, m - 1, d, h, 0);
  const end = new Date(start.getTime() + 45 * 60_000);
  return { id: `s${n++}`, userWorkoutId: workout, userProgramId: program, startedAt: start.toISOString(), finishedAt: end.toISOString() };
}
const run = (sessions: SessionSummary[], now: Date, workouts = [A, B], days = MWF) =>
  schedule({ workouts, userProgramId: 'plan', days, sessions, now });

test('the next workout follows the last one finished, wrapping round', () => {
  const wed = new Date(2026, 11, 16, 9);
  expect(run([], wed).next).toEqual(A);
  expect(run([session('wa', 2026, 12, 14)], wed).next).toEqual(B);
  expect(run([session('wa', 2026, 12, 14), session('wb', 2026, 12, 15)], wed).next).toEqual(A);
});

test('a deleted last workout falls back to the first', () => {
  expect(run([session('gone', 2026, 12, 14)], new Date(2026, 12 - 1, 16, 9)).next).toEqual(A);
});

test('a tried or empty workout does not move the order', () => {
  const sessions = [session('wa', 2026, 12, 14), session(null, 2026, 12, 15, 18, null)];
  expect(run(sessions, new Date(2026, 11, 16, 9)).next).toEqual(B);
});

test('a session that runs past midnight counts on the day it started', () => {
  const late = session('wa', 2026, 12, 14, 23);
  late.startedAt = new Date(2026, 11, 14, 23, 50).toISOString();
  late.finishedAt = new Date(2026, 11, 15, 0, 40).toISOString();
  const week = run([late], new Date(2026, 11, 15, 9)).week;
  expect(week[0].state).toBe('done');
  expect(week[1].state).toBe('rest');
});

test('the week: done, rest, today planned, and missed for a past chosen day', () => {
  const wed = new Date(2026, 11, 16, 9);
  expect(run([session('wa', 2026, 12, 14)], wed).week.map((d) => d.state)).toEqual([
    'done', 'rest', 'planned', 'rest', 'planned', 'rest', 'rest',
  ]);
  expect(run([session('wa', 2026, 12, 14)], wed).week[2].today).toBe(true);
  const fri = new Date(2026, 11, 18, 9);
  expect(run([session('wa', 2026, 12, 14)], fri).week[2].state).toBe('missed');
});

test('an extra workout on a rest day shows as done', () => {
  expect(run([session('wa', 2026, 12, 15)], new Date(2026, 11, 16, 9)).week[1].state).toBe('done');
});

test('streak: weeks in a row that hit the chosen number of days', () => {
  const past = [
    session('wa', 2026, 11, 30), session('wb', 2026, 12, 2), session('wa', 2026, 12, 4),
    session('wb', 2026, 12, 7), session('wa', 2026, 12, 9), session('wb', 2026, 12, 11),
  ];
  expect(run(past, new Date(2026, 11, 14, 9)).streak).toBe(2);
  const thisWeek = [...past, session('wa', 2026, 12, 14), session('wb', 2026, 12, 16), session('wa', 2026, 12, 18)];
  expect(run(thisWeek, new Date(2026, 11, 18, 20)).streak).toBe(3);
  // A week that fell short breaks it.
  expect(run(past.slice(1), new Date(2026, 11, 14, 9)).streak).toBe(1);
});

test('next date: today if chosen and not yet done, otherwise the next chosen day', () => {
  const mon = new Date(2026, 11, 14, 9);
  expect(run([], mon).nextDate?.getDate()).toBe(14);
  expect(run([], mon).isTrainingDay).toBe(true);
  expect(run([session('wa', 2026, 12, 14, 7)], mon).nextDate?.getDate()).toBe(16);
  expect(run([session('wa', 2026, 12, 14, 7)], mon).doneToday).toBe(true);
  expect(run([], new Date(2026, 11, 15, 9)).isTrainingDay).toBe(false);
});

test('last done, per workout', () => {
  const s = session('wa', 2026, 12, 11);
  expect(run([s], new Date(2026, 11, 14, 9)).lastDone).toEqual({ wa: s.finishedAt });
});

test('no workouts: nothing next', () => {
  expect(run([], new Date(2026, 11, 14, 9), []).next).toBeNull();
});

test('points: 200 a workout and 50 for building the plan', () => {
  expect(workoutPoints(3, true)).toBe(650);
  expect(workoutPoints(0, false)).toBe(0);
});

test('chosen days before the plan started are not missed', () => {
  const fri = new Date(2026, 11, 18, 9);
  const week = schedule({ workouts: [A, B], userProgramId: 'plan', days: MWF, sessions: [], now: fri, startedAt: new Date(2026, 11, 17, 20).toISOString() }).week;
  expect(week.map((d) => d.state)).toEqual(['rest', 'rest', 'rest', 'rest', 'planned', 'rest', 'rest']);
  // Without a start, they are.
  expect(run([], fri).week[0].state).toBe('missed');
});

test('whether this week is already met, so a streak before it can be shown', () => {
  const fri = new Date(2026, 11, 18, 19);
  const met = run([session('wa', 2026, 12, 14), session('wb', 2026, 12, 16), session(null, 2026, 12, 18, 9, null)], fri);
  expect(met).toMatchObject({ weekMet: true, streak: 1 });
  expect(run([session('wa', 2026, 12, 14)], fri).weekMet).toBe(false);
});
