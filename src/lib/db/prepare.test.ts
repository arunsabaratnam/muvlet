import { MIGRATIONS } from './migrate';
import { prepareDb } from './prepare';
import { createTestDb } from './test-db';

test('opening turns foreign keys on, like the phone needs, and migrates', async () => {
  const db = await createTestDb();
  // Like expo-sqlite, a test database starts with foreign keys off.
  expect((await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys'))?.foreign_keys).toBe(0);
  await prepareDb(db);
  expect((await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys'))?.foreign_keys).toBe(1);
  expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(
    MIGRATIONS.length,
  );
});
