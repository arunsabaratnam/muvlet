import { KG_PER_LB } from '@/features/onboarding/answers';
import { prepareDb } from '@/lib/db/prepare';
import { createTestDb } from '@/lib/db/test-db';

import { ActiveSessionError, discardSession, finishSession, getLiveSession, listFinished, saveLiveSession, startLiveSession } from './session-repo';
import type { LiveSession } from './types';

async function db() {
  const d = await createTestDb();
  await prepareDb(d);
  return d;
}

const live = (id = 'live-1', change: Partial<LiveSession> = {}): LiveSession => ({
  id,
  name: 'Full body B',
  userWorkoutId: 'wb',
  userProgramId: 'plan',
  programId: 'full-body-starter',
  startedAt: '2026-12-14T23:00:00.000Z',
  notes: '',
  exercises: [
    {
      exerciseId: 'leg-press',
      restSeconds: 120,
      repsMin: 10,
      repsMax: 12,
      sets: [
        { id: `${id}-a`, kind: 'normal', weightKg: 130 * KG_PER_LB, enteredUnit: 'lb', reps: 12, durationSeconds: null, doneAt: '2026-12-14T23:05:00.000Z' },
        { id: `${id}-b`, kind: 'normal', weightKg: 45 * KG_PER_LB, enteredUnit: 'lb', reps: null, durationSeconds: null, doneAt: null },
      ],
    },
    {
      exerciseId: 'forearm-plank',
      restSeconds: 60,
      repsMin: 20,
      repsMax: 45,
      sets: [{ id: `${id}-c`, kind: 'warmup', weightKg: null, enteredUnit: null, reps: null, durationSeconds: 30, doneAt: null }],
    },
  ],
  ...change,
});

test('the workout in progress reads back exactly after the app closes', async () => {
  const d = await db();
  await startLiveSession(d, live());
  expect(await getLiveSession(d)).toEqual(live());
});

test('no workout in progress reads as null', async () => {
  expect(await getLiveSession(await db())).toBeNull();
});

test('saving again replaces the sets', async () => {
  const d = await db();
  await startLiveSession(d, live());
  const changed = live();
  changed.exercises[0].sets = changed.exercises[0].sets.slice(0, 1);
  await saveLiveSession(d, changed);
  expect((await getLiveSession(d))!.exercises[0].sets.map((s) => s.id)).toEqual(['live-1-a']);
});

test('only one workout can be in progress', async () => {
  const d = await db();
  await startLiveSession(d, live('one'));
  await expect(startLiveSession(d, live('two'))).rejects.toBeInstanceOf(ActiveSessionError);
});

test('finishing moves it to history, newest first, with its sets and notes', async () => {
  const d = await db();
  await startLiveSession(d, live('older', { startedAt: '2026-12-10T18:00:00.000Z' }));
  await finishSession(d, 'older', '', '2026-12-10T18:45:00.000Z');
  await startLiveSession(d, live());
  await finishSession(d, 'live-1', 'Felt good', '2026-12-14T23:50:00.000Z');
  expect(await getLiveSession(d)).toBeNull();
  const history = await listFinished(d);
  expect(history.map((s) => s.id)).toEqual(['live-1', 'older']);
  expect(history[0]).toMatchObject({ notes: 'Felt good', finishedAt: '2026-12-14T23:50:00.000Z', userWorkoutId: 'wb', userProgramId: 'plan' });
  expect(history[0].sets[0]).toMatchObject({ exerciseId: 'leg-press', exercisePosition: 0, setIndex: 0, reps: 12, enteredUnit: 'lb' });
  expect(history[0].sets[2]).toMatchObject({ exerciseId: 'forearm-plank', exercisePosition: 1, kind: 'warmup', durationSeconds: 30 });
});

test('discarding leaves no session and no sets', async () => {
  const d = await db();
  await startLiveSession(d, live());
  await discardSession(d, 'live-1');
  expect(await getLiveSession(d)).toBeNull();
  expect(await d.getFirstAsync('SELECT id FROM workout_set')).toBeNull();
  expect(await d.getFirstAsync('SELECT id FROM workout_session')).toBeNull();
});

test('a weight typed in pounds keeps its unit', async () => {
  const d = await db();
  await startLiveSession(d, live());
  const set = (await getLiveSession(d))!.exercises[0].sets[1];
  expect(set.enteredUnit).toBe('lb');
  expect(set.weightKg).toBeCloseTo(45 * KG_PER_LB, 6);
});

test('an empty workout saves with no exercises', async () => {
  const d = await db();
  await startLiveSession(d, live('empty', { exercises: [], userWorkoutId: null, userProgramId: null, programId: null }));
  expect((await getLiveSession(d))!.exercises).toEqual([]);
});

test('a late save after finishing changes nothing', async () => {
  const d = await db();
  await startLiveSession(d, live());
  await finishSession(d, 'live-1', 'great', '2026-12-14T23:50:00.000Z');
  await saveLiveSession(d, { ...live(), notes: '', exercises: [] });
  const [finished] = await listFinished(d);
  expect(finished.notes).toBe('great');
  expect(finished.sets).toHaveLength(3);
});

test('a late save after discarding doesn’t bring the workout back', async () => {
  const d = await db();
  await startLiveSession(d, live());
  await discardSession(d, 'live-1');
  await saveLiveSession(d, live());
  expect(await getLiveSession(d)).toBeNull();
});
