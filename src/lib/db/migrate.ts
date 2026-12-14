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
  // 5: workouts. The plan the person picked, as their own rows they can edit (workouts and their
  // exercises), and every workout they log with its sets. Shaped like the synced tables (text ids,
  // created/updated/deleted times) so the sync can carry them later. Weights are kept in kg.
  (db) =>
    db.execAsync(`
      CREATE TABLE user_program (
        id TEXT PRIMARY KEY NOT NULL,
        program_id TEXT,
        name TEXT NOT NULL,
        content_version INTEGER NOT NULL,
        reason_codes TEXT NOT NULL DEFAULT '[]',
        started_at TEXT NOT NULL,
        ended_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE TABLE user_workout (
        id TEXT PRIMARY KEY NOT NULL,
        user_program_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE INDEX user_workout_program ON user_workout (user_program_id, position);
      CREATE TABLE user_workout_exercise (
        id TEXT PRIMARY KEY NOT NULL,
        workout_id TEXT NOT NULL REFERENCES user_workout (id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        exercise_id TEXT NOT NULL,
        sets INTEGER NOT NULL,
        reps_min INTEGER NOT NULL,
        reps_max INTEGER NOT NULL,
        rest_seconds INTEGER NOT NULL
      );
      CREATE INDEX user_workout_exercise_workout ON user_workout_exercise (workout_id, position);
      CREATE TABLE workout_session (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        user_program_id TEXT,
        user_workout_id TEXT,
        program_id TEXT,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE INDEX workout_session_finished ON workout_session (finished_at);
      CREATE TABLE workout_set (
        id TEXT PRIMARY KEY NOT NULL,
        session_id TEXT NOT NULL REFERENCES workout_session (id) ON DELETE CASCADE,
        exercise_position INTEGER NOT NULL,
        exercise_id TEXT NOT NULL,
        set_index INTEGER NOT NULL,
        kind TEXT NOT NULL,
        weight_kg REAL,
        entered_unit TEXT,
        reps INTEGER,
        duration_seconds INTEGER,
        done_at TEXT,
        reps_min INTEGER,
        reps_max INTEGER,
        rest_seconds INTEGER
      );
      CREATE INDEX workout_set_session ON workout_set (session_id, exercise_position, set_index);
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
