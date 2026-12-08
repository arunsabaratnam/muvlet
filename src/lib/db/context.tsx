import { createContext, use } from 'react';

import type { Db } from './types';

/** The app's database, put in place by `DbProvider` (or by tests, with a test database). */
export const DbContext = createContext<Db | null>(null);

export function useDb(): Db {
  const db = use(DbContext);
  if (!db) throw new Error('useDb must be used inside DbProvider');
  return db;
}

/** The database, or null where there isn't one (screens rendered on their own in tests). */
export function useOptionalDb(): Db | null {
  return use(DbContext);
}
