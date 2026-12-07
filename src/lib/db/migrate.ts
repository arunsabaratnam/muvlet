import type { Db } from './types';

/**
 * Each change to the database's shape, oldest first. The database remembers how many have
 * run (`PRAGMA user_version`), so add new ones at the end and never edit one that has shipped.
 */
export const MIGRATIONS: ((db: Db) => Promise<void>)[] = [
  // 1: small saved values, such as onboarding answers and settings, as JSON.
  (db) => db.execAsync('CREATE TABLE kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)'),
  // 2: the food log. Items keep their own nutrients (as numbers, so SQL can total long
  // histories), so nothing edited later changes a past day.
  (db) =>
    db.execAsync(`
      CREATE TABLE log_entry (
        id TEXT PRIMARY KEY NOT NULL,
        day TEXT NOT NULL,
        slot TEXT NOT NULL,
        time TEXT NOT NULL,
        name TEXT NOT NULL,
        photo_uri TEXT,
        saved_meal_id TEXT,
        servings REAL,
        portion REAL NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE INDEX log_entry_day ON log_entry (day, deleted_at);
      CREATE TABLE log_item (
        id TEXT PRIMARY KEY NOT NULL,
        entry_id TEXT NOT NULL REFERENCES log_entry (id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        food_id TEXT,
        name TEXT NOT NULL,
        grams REAL,
        amount_label TEXT,
        per100g TEXT,
        calories REAL NOT NULL,
        protein REAL NOT NULL,
        carbs REAL NOT NULL,
        fat REAL NOT NULL,
        fruit_veg_grams REAL NOT NULL DEFAULT 0,
        extra INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX log_item_entry ON log_item (entry_id, position);
    `),
  // 3: foods people saved from a nutrition label, with their values per serving.
  (db) =>
    db.execAsync(`
      CREATE TABLE custom_food (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        serving_label TEXT NOT NULL,
        serving_grams REAL,
        calories REAL NOT NULL,
        protein REAL NOT NULL,
        carbs REAL NOT NULL,
        fat REAL NOT NULL,
        photo_uri TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
    `),
  // 4: saved meals: a name, a photo, how many servings they make, and their ingredients.
  (db) =>
    db.execAsync(`
      CREATE TABLE saved_meal (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        photo_uri TEXT,
        makes REAL NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE TABLE saved_meal_item (
        id TEXT PRIMARY KEY NOT NULL,
        meal_id TEXT NOT NULL REFERENCES saved_meal (id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        food_id TEXT,
        name TEXT NOT NULL,
        grams REAL,
        amount_label TEXT,
        per100g TEXT,
        calories REAL NOT NULL,
        protein REAL NOT NULL,
        carbs REAL NOT NULL,
        fat REAL NOT NULL,
        fruit_veg_grams REAL NOT NULL DEFAULT 0
      );
      CREATE INDEX saved_meal_item_meal ON saved_meal_item (meal_id, position);
    `),
];

/** Runs the migrations this database hasn't had yet, each with its version bump, or none. */
export async function migrate(db: Db, migrations = MIGRATIONS) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let version = current; version < migrations.length; version++) {
    await db.withTransactionAsync(async () => {
      await migrations[version](db);
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
