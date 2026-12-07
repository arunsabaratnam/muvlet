import { slotFor, timeOf, today } from './dates';
import type { LogEntry, NewEntry, NewItem } from './types';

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

/** The day, meal and time for logging now: on `day` when one is being looked at. */
export function whenNow(day?: string, now = new Date()): Pick<NewEntry, 'day' | 'slot' | 'time'> {
  return { day: day ?? today(now), slot: slotFor(now), time: timeOf(now) };
}

/** A meal of one item, named after it. */
export function entryOf(when: Pick<NewEntry, 'day' | 'slot' | 'time'>, item: NewItem): NewEntry {
  return {
    ...when,
    name: item.name,
    photoUri: null,
    savedMealId: null,
    servings: null,
    portion: 1,
    items: [item],
  };
}
