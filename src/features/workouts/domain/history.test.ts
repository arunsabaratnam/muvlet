import { KG_PER_LB } from '@/features/onboarding/answers';

import { content } from '../content';
import { bests, displayWeight, previousSets, sessionKind, volumeKg, type LoggedSession, type LoggedSet } from './history';

const lb = (pounds: number) => pounds * KG_PER_LB;
const set = (exerciseId: string, setIndex: number, pounds: number | null, reps: number | null, change: Partial<LoggedSet> = {}): LoggedSet => ({
  exerciseId,
  exercisePosition: 0,
  setIndex,
  kind: 'normal',
  weightKg: pounds === null ? null : lb(pounds),
  enteredUnit: pounds === null ? null : 'lb',
  reps,
  durationSeconds: null,
  doneAt: '2026-12-10T18:10:00.000Z',
  ...change,
});
const session = (id: string, day: number, sets: LoggedSet[]): LoggedSession => ({
  id,
  name: 'Full body B',
  notes: '',
  programId: 'full-body-starter',
  userProgramId: 'plan',
  userWorkoutId: 'wb',
  startedAt: `2026-12-${String(day).padStart(2, '0')}T18:00:00.000Z`,
  finishedAt: `2026-12-${String(day).padStart(2, '0')}T18:45:00.000Z`,
  sets,
});

test('previous sets come from the newest session with the exercise, working sets only', () => {
  const history = [
    session('old', 1, [set('leg-press', 0, 100, 12)]),
    session('new', 8, [set('leg-press', 0, 40, 12, { kind: 'warmup' }), set('leg-press', 1, 120, 12), set('leg-press', 2, 120, 10)]),
    session('other', 9, [set('bicep-curl', 0, 20, 12)]),
  ];
  const previous = previousSets('leg-press', history);
  expect(previous.map((s) => [s.setIndex, s.reps])).toEqual([[0, 12], [1, 10]]);
  expect(previousSets('lat-pulldown', history)).toEqual([]);
});

test('volume counts done working sets only', () => {
  const sets = [
    set('leg-press', 0, 40, 12, { kind: 'warmup' }),
    set('leg-press', 1, 130, 12),
    set('leg-press', 2, 130, 11),
    set('leg-press', 3, 130, 10),
    set('leg-press', 4, 130, 10, { doneAt: null }),
  ];
  expect(volumeKg(sets)).toBeCloseTo(130 * KG_PER_LB * 33, 2);
});

test('no bests without earlier history', () => {
  expect(bests(session('now', 10, [set('leg-press', 0, 130, 12)]), [])).toEqual([]);
});

test('a heavier weight is a best', () => {
  const history = [session('before', 3, [set('leg-press', 0, 120, 12)])];
  expect(bests(session('now', 10, [set('leg-press', 0, 140, 12)]), history)).toEqual([
    { exerciseId: 'leg-press', type: 'heaviest', weightKg: lb(140), reps: 12 },
  ]);
});

test('more reps at the same weight is a best', () => {
  const history = [session('before', 3, [set('leg-press', 0, 120, 10)])];
  expect(bests(session('now', 10, [set('leg-press', 0, 120, 12)]), history)).toEqual([
    { exerciseId: 'leg-press', type: 'most-reps', weightKg: lb(120), reps: 12 },
  ]);
});

test('warm-ups and unticked sets are never bests', () => {
  const history = [session('before', 3, [set('leg-press', 0, 120, 10)])];
  const now = session('now', 10, [set('leg-press', 0, 200, 5, { kind: 'warmup' }), set('leg-press', 1, 300, 5, { doneAt: null })]);
  expect(bests(now, history)).toEqual([]);
});

test('a session’s kind comes from its movements', () => {
  expect(sessionKind(session('a', 1, [set('leg-press', 0, 1, 1), set('close-grip-pulldown', 0, 1, 1)]), content)).toBe('full');
  expect(sessionKind(session('b', 1, [set('dumbbell-bench-press', 0, 1, 1), set('seated-cable-row', 0, 1, 1)]), content)).toBe('upper');
  expect(sessionKind(session('c', 1, [set('dumbbell-bench-press', 0, 1, 1), set('lateral-raise', 0, 1, 1)]), content)).toBe('push');
  expect(sessionKind(session('d', 1, [set('lat-pulldown', 0, 1, 1), set('bicep-curl', 0, 1, 1)]), content)).toBe('pull');
  expect(sessionKind(session('e', 1, [set('leg-press', 0, 1, 1), set('glute-bridge', 0, 1, 1)]), content)).toBe('legs');
});

test('weights read back as they were entered', () => {
  expect(displayWeight(lb(45), 'lb', 'lb')).toBe(45);
  expect(displayWeight(lb(47.5), 'lb', 'lb')).toBe(47.5);
  expect(displayWeight(20.412, 'kg', 'lb')).toBe(20.4);
  expect(displayWeight(20, 'kg', 'kg')).toBe(20);
});

test('a best is judged against earlier sessions only', () => {
  const dec1 = session('dec1', 1, [set('leg-press', 0, 130, 10)]);
  const dec8 = session('dec8', 8, [set('leg-press', 0, 135, 10)]);
  const dec15 = session('dec15', 15, [set('leg-press', 0, 140, 10)]);
  const all = [dec1, dec8, dec15];
  expect(bests(dec1, all)).toEqual([]);
  expect(bests(dec8, all)).toEqual([{ exerciseId: 'leg-press', type: 'heaviest', weightKg: lb(135), reps: 10 }]);
});

test('previous sets are numbered from 0 over working sets, from the exercise’s first place', () => {
  const last = session('last', 8, [
    set('leg-press', 0, 40, 12, { kind: 'warmup' }),
    set('leg-press', 1, 120, 12),
    set('leg-press', 2, 120, 11),
    set('leg-press', 3, 120, 10),
    set('leg-press', 0, 90, 15, { exercisePosition: 3 }),
  ]);
  expect(previousSets('leg-press', [last]).map((s) => [s.setIndex, s.reps])).toEqual([
    [0, 12],
    [1, 11],
    [2, 10],
  ]);
});

test('a weight typed in the person’s unit reads back exactly, off the half grid too', () => {
  expect(displayWeight(11.3, 'kg', 'kg')).toBe(11.3);
  expect(displayWeight(6.8, 'kg', 'kg')).toBe(6.8);
  expect(displayWeight(21.25, 'kg', 'kg')).toBe(21.25);
  expect(displayWeight(0.2, 'kg', 'kg')).toBe(0.2);
  expect(displayWeight(lb(12.25), 'lb', 'lb')).toBe(12.25);
  expect(displayWeight(lb(1.25), 'lb', 'lb')).toBe(1.25);
  expect(displayWeight(lb(45), 'lb', 'lb')).toBe(45);
});
