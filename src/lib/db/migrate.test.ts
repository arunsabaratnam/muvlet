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

test('migration 5 adds the workout tables', async () => {
  const db = await createTestDb();
  await migrate(db);
  expect(await version(db)).toBe(5);
  for (const table of ['user_program', 'user_workout', 'user_workout_exercise', 'workout_session', 'workout_set']) {
    expect({ table, exists: await tableExists(db, table) }).toEqual({ table, exists: true });
  }
});

test('a version-4 database upgrades to 5 and keeps its food log', async () => {
  const db = await createTestDb();
  await migrate(db, MIGRATIONS.slice(0, 4));
  await db.runAsync(
    "INSERT INTO log_entry (id, day, slot, time, name, created_at, updated_at) VALUES ('e1', '2026-12-14', 'breakfast', '08:00', 'Oats', 'x', 'x')",
  );
  await migrate(db);
  expect(await version(db)).toBe(5);
  expect(await db.getFirstAsync<{ name: string }>("SELECT name FROM log_entry WHERE id = 'e1'")).toEqual({ name: 'Oats' });
});

test('deleting a session deletes its sets, with foreign keys on as in the app', async () => {
  const db = await createTestDb();
  await db.execAsync('PRAGMA foreign_keys = ON');
  await migrate(db);
  await db.runAsync(
    "INSERT INTO workout_session (id, name, started_at, created_at, updated_at) VALUES ('s1', 'Full body A', 'x', 'x', 'x')",
  );
  await db.runAsync(
    "INSERT INTO workout_set (id, session_id, exercise_position, exercise_id, set_index, kind) VALUES ('t1', 's1', 0, 'leg-press', 0, 'normal')",
  );
  await db.runAsync("DELETE FROM workout_session WHERE id = 's1'");
  expect(await db.getFirstAsync('SELECT id FROM workout_set')).toBeNull();
});
