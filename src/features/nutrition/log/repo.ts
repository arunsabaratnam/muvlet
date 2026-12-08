import type { Db } from '@/lib/db/types';

import type { LogEntry, LogItem, NewEntry, NewItem, Nutrients, Slot } from './types';

type EntryRow = {
  id: string;
  day: string;
  slot: Slot;
  time: string;
  name: string;
  photo_uri: string | null;
  saved_meal_id: string | null;
  servings: number | null;
  portion: number;
};

type ItemRow = {
  id: string;
  entry_id: string;
  food_id: string | null;
  name: string;
  grams: number | null;
  amount_label: string | null;
  per100g: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fruit_veg_grams: number;
  extra: number;
};

export function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const now = () => new Date().toISOString();

function toItem(row: ItemRow): LogItem {
  return {
    id: row.id,
    entryId: row.entry_id,
    foodId: row.food_id,
    name: row.name,
    grams: row.grams,
    amountLabel: row.amount_label,
    per100g: row.per100g ? (JSON.parse(row.per100g) as Nutrients) : null,
    nutrients: { calories: row.calories, protein: row.protein, carbs: row.carbs, fat: row.fat },
    fruitVegGrams: row.fruit_veg_grams,
    extra: row.extra === 1,
  };
}

/** Entries from rows, each with its items in order. */
async function withItems(db: Db, rows: EntryRow[]): Promise<LogEntry[]> {
  if (!rows.length) return [];
  const items = await db.getAllAsync<ItemRow>(
    `SELECT * FROM log_item WHERE entry_id IN (${rows.map(() => '?').join(', ')}) ORDER BY position`,
    ...rows.map((row) => row.id),
  );
  const byEntry = new Map<string, LogItem[]>();
  for (const item of items) {
    const list = byEntry.get(item.entry_id) ?? [];
    list.push(toItem(item));
    byEntry.set(item.entry_id, list);
  }
  return rows.map((row) => ({
    id: row.id,
    day: row.day,
    slot: row.slot,
    time: row.time,
    name: row.name,
    photoUri: row.photo_uri,
    savedMealId: row.saved_meal_id,
    servings: row.servings,
    portion: row.portion,
    items: byEntry.get(row.id) ?? [],
  }));
}

async function insertItems(
  db: Db,
  entryId: string,
  items: (Omit<LogItem, 'id' | 'entryId'> & { id?: string })[],
  start = 0,
) {
  for (const [index, item] of items.entries()) {
    await db.runAsync(
      `INSERT INTO log_item (id, entry_id, position, food_id, name, grams, amount_label, per100g,
        calories, protein, carbs, fat, fruit_veg_grams, extra)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      item.id ?? newId(),
      entryId,
      start + index,
      item.foodId,
      item.name,
      item.grams,
      item.amountLabel,
      item.per100g ? JSON.stringify(item.per100g) : null,
      item.nutrients.calories,
      item.nutrients.protein,
      item.nutrients.carbs,
      item.nutrients.fat,
      item.fruitVegGrams,
      item.extra ? 1 : 0,
    );
  }
}

export async function addEntry(db: Db, entry: NewEntry): Promise<LogEntry> {
  const id = newId();
  const stamp = now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO log_entry (id, day, slot, time, name, photo_uri, saved_meal_id, servings, portion,
        created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      entry.day,
      entry.slot,
      entry.time,
      entry.name,
      entry.photoUri,
      entry.savedMealId,
      entry.servings,
      entry.portion,
      stamp,
      stamp,
    );
    await insertItems(db, id, entry.items);
  });
  return (await getEntry(db, id)) as LogEntry;
}

/** A logged entry, or null if there's none (or it was deleted). */
export async function getEntry(db: Db, id: string): Promise<LogEntry | null> {
  const row = await db.getFirstAsync<EntryRow>(
    'SELECT * FROM log_entry WHERE id = ? AND deleted_at IS NULL',
    id,
  );
  return row ? (await withItems(db, [row]))[0] : null;
}

/** A day's meals, earliest first. */
export async function getDay(db: Db, day: string): Promise<LogEntry[]> {
  const rows = await db.getAllAsync<EntryRow>(
    'SELECT * FROM log_entry WHERE day = ? AND deleted_at IS NULL ORDER BY time, created_at',
    day,
  );
  return withItems(db, rows);
}

/** Replaces an entry's fields and items with `entry`'s. */
export async function saveEntry(db: Db, entry: LogEntry) {
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE log_entry SET day = ?, slot = ?, time = ?, name = ?, photo_uri = ?, saved_meal_id = ?,
        servings = ?, portion = ?, updated_at = ? WHERE id = ?`,
      entry.day,
      entry.slot,
      entry.time,
      entry.name,
      entry.photoUri,
      entry.savedMealId,
      entry.servings,
      entry.portion,
      now(),
      entry.id,
    );
    await db.runAsync('DELETE FROM log_item WHERE entry_id = ?', entry.id);
    await insertItems(db, entry.id, entry.items);
  });
}

/**
 * Adds one food to the end of a logged meal, counted as eaten: it isn't scaled by the meal's
 * portion or servings, so a banana added to a half-eaten bowl counts as a whole banana.
 */
export async function addItem(db: Db, entryId: string, item: NewItem) {
  await db.withTransactionAsync(async () => {
    const last = await db.getFirstAsync<{ position: number | null }>(
      'SELECT MAX(position) AS position FROM log_item WHERE entry_id = ?',
      entryId,
    );
    await insertItems(db, entryId, [{ ...item, extra: true }], (last?.position ?? -1) + 1);
    await db.runAsync('UPDATE log_entry SET updated_at = ? WHERE id = ?', now(), entryId);
  });
}

/** Hides an entry; `restore` brings it back (Undo). */
export async function softDelete(db: Db, id: string) {
  const stamp = now();
  await db.runAsync('UPDATE log_entry SET deleted_at = ?, updated_at = ? WHERE id = ?', stamp, stamp, id);
}

export async function restore(db: Db, id: string) {
  await db.runAsync('UPDATE log_entry SET deleted_at = NULL, updated_at = ? WHERE id = ?', now(), id);
}

/** A day's calories and protein, worked out as `entryTotals` does: servings × portion, extras once. */
export type DayNutrients = { day: string; calories: number; protein: number };

/**
 * A past day with meals: its totals, how many meals and foods were logged (a photo meal can have
 * no foods), and its first three meals' photos (null for no photo).
 */
export type PastDay = DayNutrients & { meals: number; foods: number; photos: (string | null)[] };

// What an item counts for on its day: extras once, everything else × servings × portion.
const EATEN = 'CASE WHEN i.extra = 1 THEN 1 ELSE COALESCE(e.servings, 1) * e.portion END';
const DAY_TOTALS = `e.day AS day, COALESCE(SUM(i.calories * ${EATEN}), 0) AS calories,
      COALESCE(SUM(i.protein * ${EATEN}), 0) AS protein`;

/**
 * Calories and protein eaten on each day from `from` to `to` (inclusive) that has foods logged,
 * oldest first. A day of photos with no foods says nothing about what was eaten, so it's left out.
 */
export async function dayNutrients(db: Db, from: string, to: string): Promise<DayNutrients[]> {
  // Worked out in SQL, so a year of history doesn't mean loading a year of meals.
  return db.getAllAsync<DayNutrients>(
    `SELECT ${DAY_TOTALS}
      FROM log_entry e JOIN log_item i ON i.entry_id = e.id
      WHERE e.day >= ? AND e.day <= ? AND e.deleted_at IS NULL
      GROUP BY e.day ORDER BY e.day`,
    from,
    to,
  );
}

/** Up to `limit` days before `before` that have meals, newest first. */
export async function pastDays(db: Db, before: string, limit: number): Promise<PastDay[]> {
  // Every day with meals, photo meals with no foods included.
  const days = await db.getAllAsync<Omit<PastDay, 'photos'>>(
    `SELECT ${DAY_TOTALS}, COUNT(DISTINCT e.id) AS meals, COUNT(i.id) AS foods
      FROM log_entry e LEFT JOIN log_item i ON i.entry_id = e.id
      WHERE e.day < ? AND e.deleted_at IS NULL
      GROUP BY e.day ORDER BY e.day DESC LIMIT ?`,
    before,
    limit,
  );
  if (!days.length) return [];
  const meals = await db.getAllAsync<{ day: string; photo_uri: string | null }>(
    `SELECT day, photo_uri FROM log_entry
      WHERE day IN (${days.map(() => '?').join(', ')}) AND deleted_at IS NULL
      ORDER BY day, time, created_at`,
    ...days.map((d) => d.day),
  );
  const photos = new Map<string, (string | null)[]>();
  for (const meal of meals) {
    const list = photos.get(meal.day) ?? [];
    if (list.length < 3) list.push(meal.photo_uri);
    photos.set(meal.day, list);
  }
  return days.map((d) => ({ ...d, photos: photos.get(d.day) ?? [] }));
}

/** The latest of each meal logged since `since`, newest first, for quick re-logging. */
export async function recentEntries(db: Db, since: string, limit = 20): Promise<LogEntry[]> {
  const rows = await db.getAllAsync<EntryRow>(
    `SELECT * FROM log_entry WHERE day >= ? AND deleted_at IS NULL
      ORDER BY day DESC, time DESC, created_at DESC`,
    since,
  );
  const seen = new Set<string>();
  const latest = rows.filter((row) => {
    const key = row.name.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return withItems(db, latest.slice(0, limit));
}
