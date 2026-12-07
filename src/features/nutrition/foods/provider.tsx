import { importDatabaseFromAssetAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState, type ReactNode } from 'react';

import type { Db } from '@/lib/db/types';

import { FoodsContext } from './context';

/** Named by its data version: a new database ships under a new name and is copied afresh. */
const FOODS_DB = 'foods-fdc-2024.db';

/**
 * Copies the bundled food database out of the app (once) and opens it read-only. Opened
 * directly, not with a second SQLiteProvider: expo-sqlite keeps one database for those, so a
 * second would close the app's own.
 */
export function FoodsProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Db | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    let opened: SQLiteDatabase | null = null;
    (async () => {
      await importDatabaseFromAssetAsync(FOODS_DB, {
        assetId: require('../../../../assets/foods/foods-fdc-2024.db'),
      });
      opened = await openDatabaseAsync(FOODS_DB);
      await opened.execAsync('PRAGMA query_only = ON');
      if (live) setDb(opened);
    })().catch(() => {
      // Search still offers recent meals and Quick add without it.
      if (live) setDb(null);
    });
    return () => {
      live = false;
      opened?.closeAsync().catch(() => {});
    };
  }, []);

  return <FoodsContext value={db}>{children}</FoodsContext>;
}
