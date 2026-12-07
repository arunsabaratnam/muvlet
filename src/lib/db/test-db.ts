/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';

import type { Db } from './types';

/**
 * A fresh in-memory database for tests, on Node's own SQLite. Never imported by the app.
 * Foreign keys start off, as they do in expo-sqlite, so tests see what the phone sees.
 */
export async function createTestDb(): Promise<Db> {
  return wrapSqlite(new DatabaseSync(':memory:', { enableForeignKeyConstraints: false }));
}

/** A Node SQLite database behind the app's `Db` interface, for tests. */
export function wrapSqlite(sqlite: DatabaseSync): Db {
  return {
    async execAsync(sql) {
      sqlite.exec(sql);
    },
    async runAsync(sql, ...params) {
      const result = sqlite.prepare(sql).run(...params);
      return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
    },
    async getAllAsync<T>(sql: string, ...params: (string | number | null)[]) {
      return sqlite.prepare(sql).all(...params) as T[];
    },
    async getFirstAsync<T>(sql: string, ...params: (string | number | null)[]) {
      return (sqlite.prepare(sql).get(...params) ?? null) as T | null;
    },
    async withTransactionAsync(task) {
      sqlite.exec('BEGIN');
      try {
        await task();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
