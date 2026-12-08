import { migrate } from './migrate';
import type { Db } from './types';

/**
 * Readies the database each time the app opens it: write-ahead logging, so reads don't wait on
 * writes; foreign keys, which SQLite leaves off; then any migrations not yet run.
 */
export async function prepareDb(db: Db) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  await migrate(db);
}
