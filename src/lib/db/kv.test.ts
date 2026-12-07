import { getJson, setJson } from './kv';
import { migrate } from './migrate';
import { createTestDb } from './test-db';

async function freshDb() {
  const db = await createTestDb();
  await migrate(db);
  return db;
}

test('missing keys read as null', async () => {
  expect(await getJson(await freshDb(), 'nothing.here')).toBeNull();
});

test('values round-trip as JSON', async () => {
  const db = await freshDb();
  await setJson(db, 'thing', { a: 1, b: ['x'] });
  expect(await getJson(db, 'thing')).toEqual({ a: 1, b: ['x'] });
});

test('setting a key again replaces it', async () => {
  const db = await freshDb();
  await setJson(db, 'thing', 1);
  await setJson(db, 'thing', 2);
  expect(await getJson(db, 'thing')).toBe(2);
});
