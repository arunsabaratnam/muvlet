/** A value bound to a `?` in a query. */
export type SQLParam = string | number | null;

/**
 * The part of an expo-sqlite database the app uses. Kept small so logic can run against
 * Node's own SQLite in tests (see `test-db.ts`).
 */
export type Db = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: SQLParam[]): Promise<{ lastInsertRowId: number; changes: number }>;
  getAllAsync<T>(sql: string, ...params: SQLParam[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: SQLParam[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
};
