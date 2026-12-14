import * as Notifications from 'expo-notifications';

import { prepareDb } from '@/lib/db/prepare';
import { createTestDb } from '@/lib/db/test-db';

import { adjustRest, loadRest, remaining, skipRest, startRest } from './rest-timer';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

const mocked = Notifications as jest.Mocked<typeof Notifications>;
const now = new Date('2026-12-14T23:00:00.000Z');
const at = (seconds: number) => new Date(now.getTime() + seconds * 1000);

async function db() {
  const d = await createTestDb();
  await prepareDb(d);
  return d;
}

beforeEach(() => {
  jest.clearAllMocks();
  mocked.getPermissionsAsync.mockResolvedValue({ granted: true } as never);
  let n = 0;
  mocked.scheduleNotificationAsync.mockImplementation(async () => `note-${++n}`);
});

test('remaining counts down and stops at 0', () => {
  const rest = { endsAt: at(90).toISOString(), exerciseId: 'leg-press' };
  expect(remaining(rest, at(30))).toBe(60);
  expect(remaining(rest, at(120))).toBe(0);
  expect(remaining(null, now)).toBe(0);
});

test('starting a rest schedules "Rest done" for when it ends, without asking permission', async () => {
  const rest = await startRest(await db(), 90, 'leg-press', now);
  expect(rest).toEqual({ endsAt: at(90).toISOString(), exerciseId: 'leg-press' });
  expect(mocked.scheduleNotificationAsync).toHaveBeenCalledWith({
    content: { title: 'Rest done', body: 'Next set' },
    trigger: { type: 'date', date: at(90) },
  });
  expect(Notifications.requestPermissionsAsync).toBeUndefined();
});

test('with notifications not allowed, nothing is scheduled', async () => {
  mocked.getPermissionsAsync.mockResolvedValue({ granted: false } as never);
  await startRest(await db(), 90, 'leg-press', now);
  expect(mocked.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('+15 adds 15 seconds and moves the notification', async () => {
  const d = await db();
  await startRest(d, 90, 'leg-press', now);
  const rest = await adjustRest(d, 15, at(10));
  expect(rest!.endsAt).toBe(at(105).toISOString());
  expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('note-1');
  expect(mocked.scheduleNotificationAsync).toHaveBeenLastCalledWith(expect.objectContaining({ trigger: { type: 'date', date: at(105) } }));
});

test('taking off more than is left ends the rest', async () => {
  const d = await db();
  await startRest(d, 30, 'leg-press', now);
  expect(await adjustRest(d, -15, at(20))).toBeNull();
  expect(await loadRest(d)).toBeNull();
});

test('skipping cancels the notification and clears the rest', async () => {
  const d = await db();
  await startRest(d, 90, 'leg-press', now);
  await skipRest(d);
  expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('note-1');
  expect(await loadRest(d)).toBeNull();
});

test('the rest survives the app closing', async () => {
  const d = await db();
  const started = await startRest(d, 90, 'leg-press', now);
  expect(await loadRest(d)).toEqual(started);
});

test('a new rest replaces the last one and its notification', async () => {
  const d = await db();
  await startRest(d, 90, 'leg-press', now);
  await startRest(d, 60, 'lat-pulldown', at(100));
  expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('note-1');
  expect(await loadRest(d)).toEqual({ endsAt: at(160).toISOString(), exerciseId: 'lat-pulldown' });
});

test('two quick +15s add 30 seconds and leave one notification', async () => {
  const d = await db();
  await startRest(d, 90, 'leg-press', now);
  const [, last] = await Promise.all([adjustRest(d, 15, at(10)), adjustRest(d, 15, at(10))]);
  expect(last!.endsAt).toBe(at(120).toISOString());
  const scheduled = mocked.scheduleNotificationAsync.mock.results.length;
  const cancelled = mocked.cancelScheduledNotificationAsync.mock.calls.map(([id]) => id);
  expect(scheduled).toBe(3);
  expect(cancelled.sort()).toEqual(['note-1', 'note-2']);
});
