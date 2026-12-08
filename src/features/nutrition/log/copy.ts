import { slotFor, timeOf, today } from './dates';
import type { LogEntry, NewEntry } from './types';

/** The same meal again, logged now (on `day`, when logging to a day being looked at). */
export function copyToNow(entry: LogEntry, now = new Date(), day = today(now)): NewEntry {
  return {
    day,
    slot: slotFor(now),
    time: timeOf(now),
    name: entry.name,
    photoUri: entry.photoUri,
    savedMealId: entry.savedMealId,
    servings: entry.servings,
    portion: entry.portion,
    items: entry.items.map(({ id: _id, entryId: _entryId, ...item }) => item),
  };
}
