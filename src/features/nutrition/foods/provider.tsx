import { Directory, File, Paths } from 'expo-file-system';
import { importDatabaseFromAssetAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState, type ReactNode } from 'react';

import type { Db } from '@/lib/db/types';

import { FoodsContext } from './context';

/** The data version inside the bundled database (`meta.version`), written by build-foods.ts. */
export const FOODS_VERSION = 'fdc-2024-2';
const FOODS_DB = `foods-${FOODS_VERSION}.db`;
const FOODS_ASSET = require('../../../../assets/foods/foods-fdc-2024-2.db');

/**
 * Copies the database out of the app (afresh with `fresh`), opens it read-only, and checks it
 * can be read and is the version this app ships. A copy cut short (killed mid-copy, full disk)
 * opens fine but fails that check.
 */
async function openCopy(fresh: boolean): Promise<SQLiteDatabase> {
  await importDatabaseFromAssetAsync(FOODS_DB, { assetId: FOODS_ASSET, forceOverwrite: fresh });
  const db = await openDatabaseAsync(FOODS_DB);
  try {
    await db.execAsync('PRAGMA query_only = ON');
    const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'version'");
    if (row?.value !== FOODS_VERSION) {
      throw new Error(`Food database is ${row?.value ?? 'unreadable'}, expected ${FOODS_VERSION}`);
    }
    return db;
  } catch (error) {
    await db.closeAsync().catch(() => {});
    throw error;
  }
}

/** The copy already there, or a fresh one when that copy is broken or out of date. */
async function openFoodsDb() {
  try {
    return await openCopy(false);
  } catch {
    return openCopy(true);
  }
}

/**
 * Deletes copies left by earlier versions of the app (foods-<older version>.db and its -wal,
 * -shm or -journal files), once this version's copy has opened. Never throws: a stray old copy
 * is better than a crash.
 */
function removeOldCopies() {
  try {
    const folder = new Directory(Paths.document, 'SQLite');
    if (!folder.exists) return;
    for (const item of folder.list()) {
      if (
        item instanceof File &&
        /^foods-.+\.db(-wal|-shm|-journal)?$/.test(item.name) &&
        !item.name.startsWith(FOODS_DB)
      ) {
        item.delete();
      }
    }
  } catch {
    // Left for next time.
  }
}

/**
 * Opens the bundled food database for search. Opened directly, not with a second
 * SQLiteProvider: expo-sqlite keeps one database for those, so a second would close the app's
 * own.
 */
export function FoodsProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Db | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    let opened: SQLiteDatabase | null = null;
    openFoodsDb().then(
      (ready) => {
        // Let go of a database that finished opening after this was unmounted.
        if (!live) ready.closeAsync().catch(() => {});
        else {
          opened = ready;
          setDb(ready);
          removeOldCopies();
        }
      },
      // Search still offers recent meals and Quick add without it.
      () => live && setDb(null),
    );
    return () => {
      live = false;
      opened?.closeAsync().catch(() => {});
    };
  }, []);

  return <FoodsContext value={db}>{children}</FoodsContext>;
}
