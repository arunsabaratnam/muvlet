import { setJson } from '@/lib/db/kv';
import { migrate } from '@/lib/db/migrate';
import { createTestDb } from '@/lib/db/test-db';

import { DEFAULT_ANSWERS } from './answers';
import { ANSWERS_KEY, loadAnswers, saveAnswers } from './saved-answers';

async function freshDb() {
  const db = await createTestDb();
  await migrate(db);
  return db;
}

test('no saved answers reads as null', async () => {
  expect(await loadAnswers(await freshDb())).toBeNull();
});

test('saved answers come back the same', async () => {
  const db = await freshDb();
  const answers = { ...DEFAULT_ANSWERS, goal: 'Lose some fat' as const, age: 16, weightKg: 70 };
  await saveAnswers(db, answers);
  expect(await loadAnswers(db)).toEqual(answers);
});

test('answers saved by an older version gain the new fields', async () => {
  const db = await freshDb();
  await setJson(db, ANSWERS_KEY, { goal: 'Get stronger' });
  const loaded = await loadAnswers(db);
  expect(loaded?.goal).toBe('Get stronger');
  expect(loaded?.minutes).toBe(45);
  expect(loaded?.reminders).toBe('Gentle');
});
