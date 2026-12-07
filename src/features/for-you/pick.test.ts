import { MOCK_STEPS, type Step, type StepId, type Week } from '@/features/today/day';
import { DAYS } from '@/features/today/days';

import { DEFAULT_PICKS, pickReads } from './pick';
import { READS } from './reads';

const week: Week = { streak: 4 };

const withDone = (steps: Step[], ...ids: StepId[]) =>
  steps.map((step) => (ids.includes(step.id) ? { ...step, doneAt: 20 * 60 } : step));

const workoutWith = (change: Partial<Step>) =>
  MOCK_STEPS.map((step) => (step.id === 'workout' ? { ...step, ...change } : step));

const normal = { steps: DAYS.normal.steps, week: DAYS.normal.week, paused: false };
const workoutDone = { steps: withDone(MOCK_STEPS, 'workout'), week, paused: false };
const allDone = { steps: withDone(MOCK_STEPS, 'workout', 'dinner'), week, paused: false };
const rest = { steps: DAYS.rest.steps, week: DAYS.rest.week, paused: false };
const paused = { steps: DAYS.paused.steps, week: DAYS.paused.week, paused: true };

test('before a workout, the reads are about the workout', () => {
  expect(pickReads(normal)).toEqual(['add-a-little', 'bench-setup', 'machine-taken']);
  expect(DEFAULT_PICKS).toEqual(['add-a-little', 'bench-setup', 'machine-taken']);
});

test('a lighter comeback starts with how heavy to start', () => {
  const back = { steps: DAYS.back.steps, week: DAYS.back.week, paused: false };
  expect(pickReads(back)[0]).toBe('how-heavy');
  expect(pickReads({ steps: workoutWith({ lite: true }), week, paused: false })[0]).toBe(
    'how-heavy',
  );
});

test('after the workout, recovery comes first, then food', () => {
  expect(pickReads(workoutDone)).toEqual(['sore-or-hurt', 'protein', 'rest-days']);
  expect(pickReads(allDone)).toEqual(['sore-or-hurt', 'breakfasts', 'rest-days']);
});

test('a rest day is about rest', () => {
  expect(pickReads(rest)).toEqual(['rest-days', 'easy-stretch', 'protein']);
});

test('a skipped workout reads like a day without one', () => {
  const skipped = workoutWith({ doneAt: 18 * 60, skipped: true });
  expect(pickReads({ steps: skipped, week, paused: false })).toEqual([
    'rest-days',
    'easy-stretch',
    'protein',
  ]);
});

test('on a break, an easy stretch comes first', () => {
  expect(pickReads(paused)).toEqual(['easy-stretch', 'rest-days', 'protein']);
});

test('Sage is never always second', () => {
  const seconds = [normal, workoutDone, allDone, rest, paused].map(
    (day) => READS[pickReads(day)[1]].coach,
  );
  expect(seconds.filter((coach) => coach !== 'sage').length).toBeGreaterThanOrEqual(3);
});
