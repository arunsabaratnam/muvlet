import { MOCK_STEPS, type Step, type StepId } from '@/features/today/day';
import { DAYS } from '@/features/today/days';

import {
  coachProgress,
  dayKey,
  dayStateOf,
  isNew,
  nextRelease,
  pickRead,
  type PickInput,
} from './pick';
import { READ_IDS, type ReadId } from './reads';

const withDone = (steps: Step[], ...ids: StepId[]) =>
  steps.map((step) => (ids.includes(step.id) ? { ...step, doneAt: 20 * 60 } : step));

const workoutWith = (change: Partial<Step>) =>
  MOCK_STEPS.map((step) => (step.id === 'workout' ? { ...step, ...change } : step));

// One read a day, from the coach series.

const base: PickInput = { date: '2026-12-07', state: 'to-come', first: false, read: {}, history: [] };
const readAll = (except: ReadId[] = []) =>
  Object.fromEntries(READ_IDS.filter((id) => !except.includes(id)).map((id) => [id, '2026-12-01']));

describe('today\'s read', () => {
  test('the day picks which coach speaks', () => {
    expect(pickRead({ ...base, state: 'to-come' })).toBe('first-session');
    expect(pickRead({ ...base, state: 'done' })).toBe('sore-or-hurt');
    expect(pickRead({ ...base, state: 'rest' })).toBe('protein');
    expect(pickRead({ ...base, state: 'paused' })).toBe('sore-or-hurt');
    // On a break only Luna and Sage speak while they have reads.
    const lunaDone = { ...base, state: 'paused' as const, read: { 'sore-or-hurt': '2026-12-01', 'rest-days': '2026-12-01', sleep: '2026-12-01', 'easy-stretch': '2026-12-01' } };
    expect(pickRead(lunaDone)).toBe('protein');
  });

  test('a coach gives their next unread read, in order', () => {
    expect(pickRead({ ...base, read: { 'first-session': '2026-12-01' } })).toBe('bench-setup');
  });

  test('the first day starts with how heavy to start', () => {
    expect(pickRead({ ...base, first: true })).toBe('how-heavy');
  });

  test('a read opened today stays today\'s, even when the day moves on', () => {
    const opened = { date: '2026-12-07', id: 'first-session' as ReadId };
    expect(pickRead({ ...base, state: 'done', opened })).toBe('first-session');
    // Opened on an earlier day, it no longer holds.
    expect(pickRead({ ...base, state: 'done', opened: { ...opened, date: '2026-12-06' } })).toBe(
      'sore-or-hurt',
    );
  });

  test("yesterday's coach steps aside if another has something", () => {
    const history = [{ date: '2026-12-06', id: 'first-session' as ReadId }];
    expect(pickRead({ ...base, history, read: { 'first-session': '2026-12-06' } })).toBe('how-heavy');
    // Axel is the only coach with anything left, so it's still Axel.
    const onlyAxel = readAll(['bench-setup']);
    expect(pickRead({ ...base, history, read: onlyAxel })).toBe('bench-setup');
  });

  test('a question asked on an earlier day picks the next read', () => {
    const queued = { date: '2026-12-06', id: 'sleep' as ReadId };
    expect(pickRead({ ...base, queued })).toBe('sleep');
    // Not on the day it was asked, not once read, not if it doesn't fit.
    expect(pickRead({ ...base, queued: { ...queued, date: '2026-12-07' } })).toBe('first-session');
    expect(pickRead({ ...base, queued, read: { sleep: '2026-12-06' } })).toBe('first-session');
    expect(pickRead({ ...base, queued: { date: '2026-12-06', id: 'home-corner' } })).toBe(
      'first-session',
    );
  });

  test('a picked read gets its day, then picking moves on', () => {
    const queued = { date: '2026-12-06', id: 'sleep' as ReadId };
    const history = [{ date: '2026-12-07', id: 'sleep' as ReadId }];
    // Shown on the 7th and not read: on the 8th the day chooses again.
    expect(pickRead({ ...base, date: '2026-12-08', queued, history })).toBe('first-session');
  });

  test('reads only show where they fit', () => {
    const atHome = { ...base, place: 'home' as const, read: { 'first-session': '2026-12-01', 'bench-setup': '2026-12-01' } };
    expect(pickRead(atHome)).toBe('home-corner');
    const atGym = { ...atHome, place: 'gym' as const };
    expect(pickRead(atGym)).toBe('machine-taken');
  });

  test('a read comes out on its day', () => {
    const allButWater = readAll(['water']);
    expect(pickRead({ ...base, read: allButWater })).toBeNull();
    expect(pickRead({ ...base, date: '2026-12-14', read: allButWater })).toBe('water');
    // "Try a day" days in the autumn still have the launch reads.
    expect(pickRead({ ...base, date: '2026-09-28' })).toBe('first-session');
  });

  test('caught up when everything is read', () => {
    expect(pickRead({ ...base, date: '2026-12-20', read: readAll() })).toBeNull();
  });
});

describe('releases and progress', () => {
  test('new for the week it comes out', () => {
    expect(isNew('water', '2026-12-13')).toBe(false);
    expect(isNew('water', '2026-12-14')).toBe(true);
    expect(isNew('water', '2026-12-20')).toBe(true);
    expect(isNew('water', '2026-12-21')).toBe(false);
    expect(isNew('protein', '2026-09-01')).toBe(false);
  });

  test('when the next reads come out', () => {
    expect(nextRelease('2026-12-07')).toBe('2026-12-14');
    expect(nextRelease('2026-12-14')).toBeNull();
  });

  test("a coach's progress counts the reads that fit and are out", () => {
    expect(coachProgress('axel', base)).toEqual({ total: 3, done: 0, next: 'first-session' });
    expect(coachProgress('sage', base).total).toBe(3);
    expect(coachProgress('sage', { ...base, date: '2026-12-14', read: { protein: 'x', 'around-training': 'x', breakfasts: 'x' } })).toEqual({
      total: 4,
      done: 3,
      next: 'water',
      fresh: 'water',
    });
    // A new read is flagged even when earlier ones are still unread.
    expect(coachProgress('sage', { ...base, date: '2026-12-14' })).toEqual({
      total: 4,
      done: 0,
      next: 'protein',
      fresh: 'water',
    });
    expect(coachProgress('rex', { ...base, read: readAll() })).toEqual({ total: 4, done: 4 });
  });
});

describe('the day', () => {
  test('the state of the day', () => {
    expect(dayStateOf(DAYS.normal.steps, false)).toBe('to-come');
    expect(dayStateOf(withDone(MOCK_STEPS, 'workout'), false)).toBe('done');
    expect(dayStateOf(DAYS.rest.steps, false)).toBe('rest');
    expect(dayStateOf(DAYS.missed.steps, false)).toBe('rest');
    expect(dayStateOf(DAYS.paused.steps, true)).toBe('paused');
    expect(dayStateOf(workoutWith({ doneAt: 18 * 60, skipped: true }), false)).toBe('rest');
  });

  test('a day is its local date', () => {
    expect(dayKey(new Date(2026, 11, 7, 23, 59))).toBe('2026-12-07');
    expect(dayKey(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
  });
});
