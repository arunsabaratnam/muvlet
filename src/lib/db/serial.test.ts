import { getJson, setJson } from './kv';
import { migrate } from './migrate';
import { serialized } from './serial';
import { createTestDb } from './test-db';

async function freshDb() {
  const db = await createTestDb();
  await migrate(db);
  return db;
}

test('transactions that overlap both commit, one after the other', async () => {
  const db = serialized(await freshDb());
  await Promise.all([
    db.withTransactionAsync(() => setJson(db, 'a', 1)),
    db.withTransactionAsync(() => setJson(db, 'b', 2)),
  ]);
  expect(await getJson(db, 'a')).toBe(1);
  expect(await getJson(db, 'b')).toBe(2);
});

test('a failed transaction is undone and the next one still runs', async () => {
  const db = serialized(await freshDb());
  const failing = db.withTransactionAsync(async () => {
    await setJson(db, 'a', 1);
    throw new Error('boom');
  });
  const next = db.withTransactionAsync(() => setJson(db, 'b', 2));
  await expect(failing).rejects.toThrow('boom');
  await next;
  expect(await getJson(db, 'a')).toBeNull();
  expect(await getJson(db, 'b')).toBe(2);
});
