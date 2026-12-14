import * as Notifications from 'expo-notifications';

import { notifyChanged } from '@/lib/db/changes';
import { getJson, setJson } from '@/lib/db/kv';
import type { Db } from '@/lib/db/types';

/** The rest running between sets, or null. It ends at a time, so it keeps going while the app is closed. */
export type Rest = { endsAt: string; exerciseId: string } | null;

const KEY = 'workouts.rest';
/** The change signal's name for the rest: readers re-read when it moves. */
export const REST_CHANGED = 'kv:workouts.rest';

type Saved = { endsAt: string; exerciseId: string; notificationId: string | null };

async function read(db: Db): Promise<Saved | null> {
  const saved = await getJson<Saved>(db, KEY);
  return saved && typeof saved.endsAt === 'string' ? saved : null;
}

const asRest = (saved: Saved | null): Rest => (saved ? { endsAt: saved.endsAt, exerciseId: saved.exerciseId } : null);

async function cancel(saved: Saved | null) {
  if (!saved?.notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(saved.notificationId);
  } catch {
    // Already shown or gone: nothing to cancel.
  }
}

/** "Rest done" at `endsAt`, only if notifications are already allowed: a rest never asks. */
async function schedule(endsAt: Date): Promise<string | null> {
  try {
    const { granted } = await Notifications.getPermissionsAsync();
    if (!granted) return null;
    return await Notifications.scheduleNotificationAsync({
      content: { title: 'Rest done', body: 'Next set' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endsAt },
    });
  } catch {
    // The timer on screen still runs; only the nudge is lost.
    return null;
  }
}

// One change at a time: two quick taps of +15 each read the rest the other one wrote.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task).finally(() => notifyChanged([REST_CHANGED]));
  queue = run.catch(() => {});
  return run;
}

async function save(db: Db, endsAt: Date, exerciseId: string): Promise<Rest> {
  const saved: Saved = { endsAt: endsAt.toISOString(), exerciseId, notificationId: await schedule(endsAt) };
  await setJson(db, KEY, saved);
  return asRest(saved);
}

/** Starts a rest after a ticked set, replacing any rest still running. */
export function startRest(db: Db, seconds: number, exerciseId: string, now: Date): Promise<Rest> {
  return inTurn(async () => {
    await cancel(await read(db));
    return save(db, new Date(now.getTime() + seconds * 1000), exerciseId);
  });
}

/** Adds (or takes off) seconds. Taking off more than is left ends the rest. */
export function adjustRest(db: Db, deltaSeconds: number, now: Date): Promise<Rest> {
  return inTurn(async () => {
    const saved = await read(db);
    if (!saved) return null;
    const endsAt = new Date(new Date(saved.endsAt).getTime() + deltaSeconds * 1000);
    await cancel(saved);
    if (endsAt.getTime() <= now.getTime()) {
      await setJson(db, KEY, null);
      return null;
    }
    return save(db, endsAt, saved.exerciseId);
  });
}

/** Ends the rest now. */
export function skipRest(db: Db): Promise<void> {
  return inTurn(async () => {
    await cancel(await read(db));
    await setJson(db, KEY, null);
  });
}

/** Seconds left, never below 0. */
export function remaining(rest: Rest, now: Date): number {
  if (!rest) return 0;
  return Math.max(0, Math.ceil((new Date(rest.endsAt).getTime() - now.getTime()) / 1000));
}

/** The rest saved before the app closed, if any. */
export async function loadRest(db: Db): Promise<Rest> {
  return asRest(await read(db));
}
