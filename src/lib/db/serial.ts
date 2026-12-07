import type { Db } from './types';

/**
 * The same database, with transactions run one at a time. The app shares one connection, so a
 * second transaction started while one is open (a quick double tap) would otherwise fail and
 * roll the first one back with it.
 */
export function serialized(db: Db): Db {
  let queue: Promise<unknown> = Promise.resolve();
  return {
    execAsync: (sql) => db.execAsync(sql),
    runAsync: (sql, ...params) => db.runAsync(sql, ...params),
    getAllAsync: (sql, ...params) => db.getAllAsync(sql, ...params),
    getFirstAsync: (sql, ...params) => db.getFirstAsync(sql, ...params),
    withTransactionAsync(task) {
      const run = queue.then(() => db.withTransactionAsync(task));
      // The next one waits for this one to finish, whether it worked or not.
      queue = run.catch(() => {});
      return run;
    },
  };
}
