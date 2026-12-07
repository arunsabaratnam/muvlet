import { migrate, MIGRATIONS } from './migrate';
import { createTestDb } from './test-db';
import type { Db } from './types';

async function version(db: Db) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version;
}

async function tableExists(db: Db, name: string) {
  const row = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
    name,
  );
  return row !== null;
}

test('migrate brings a new database to the latest version', async () => {
  const db = await createTestDb();
  await migrate(db);
  expect(await version(db)).toBe(MIGRATIONS.length);
  expect(await tableExists(db, 'kv')).toBe(true);
});

test('migrate is safe to run twice', async () => {
  const db = await createTestDb();
  await migrate(db);
  await migrate(db);
  expect(await version(db)).toBe(MIGRATIONS.length);
});

test('a failing migration leaves the database as it was', async () => {
  const db = await createTestDb();
  await migrate(db);
  const broken = async (d: Db) => {
    await d.execAsync('CREATE TABLE half_done (id INTEGER)');
    throw new Error('boom');
  };
  await expect(migrate(db, [...MIGRATIONS, broken])).rejects.toThrow('boom');
  expect(await version(db)).toBe(MIGRATIONS.length);
  expect(await tableExists(db, 'half_done')).toBe(false);
});
