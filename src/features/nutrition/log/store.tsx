import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useDb } from '@/lib/db/context';

import {
  addEntry,
  addItem,
  dayNutrients,
  getDay,
  getEntry,
  pastDays,
  restore,
  saveEntry,
  softDelete,
  type DayNutrients,
  type PastDay,
} from './repo';
import { dayTotals } from './totals';
import type { LogEntry, NewEntry, NewItem } from './types';

/** How long "Undo" stays after a delete; longer with a screen reader, to reach the button. */
export const UNDO_MS = 5000;
export const UNDO_SCREEN_READER_MS = 20000;

type Deleted = { id: string; name: string };

type FoodLog = {
  /** Goes up after every change, so screens showing the log read it again. */
  version: number;
  add: (entry: NewEntry) => Promise<LogEntry>;
  save: (entry: LogEntry) => Promise<void>;
  /** Adds a food to the end of a logged meal. */
  addItem: (entryId: string, item: NewItem) => Promise<void>;
  /** Hides a meal and offers Undo for a few seconds. */
  remove: (id: string, name: string) => Promise<void>;
  undo: () => Promise<void>;
  lastDeleted: Deleted | null;
};

const Context = createContext<FoodLog | null>(null);

/** Owns every change to the food log, so all of Food stays in step. */
export function FoodLogProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const [version, setVersion] = useState(0);
  const [lastDeleted, setLastDeleted] = useState<Deleted | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bump = () => setVersion((v) => v + 1);

  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    [],
  );

  const log: FoodLog = {
    version,
    lastDeleted,
    add: async (entry) => {
      const added = await addEntry(db, entry);
      bump();
      return added;
    },
    save: async (entry) => {
      await saveEntry(db, entry);
      bump();
    },
    addItem: async (entryId, item) => {
      await addItem(db, entryId, item);
      bump();
    },
    remove: async (id, name) => {
      await softDelete(db, id);
      bump();
      if (undoTimer.current) clearTimeout(undoTimer.current);
      setLastDeleted({ id, name });
      AccessibilityInfo.announceForAccessibility(`${name} deleted. Undo is available.`);
      const screenReader = await AccessibilityInfo.isScreenReaderEnabled().catch(() => false);
      undoTimer.current = setTimeout(
        () => setLastDeleted(null),
        screenReader ? UNDO_SCREEN_READER_MS : UNDO_MS,
      );
    },
    undo: async () => {
      if (!lastDeleted) return;
      if (undoTimer.current) clearTimeout(undoTimer.current);
      setLastDeleted(null);
      await restore(db, lastDeleted.id);
      bump();
    },
  };

  return <Context value={log}>{children}</Context>;
}

export function useFoodLog(): FoodLog {
  const log = use(Context);
  if (!log) throw new Error('useFoodLog must be used inside FoodLogProvider');
  return log;
}

/** A day's meals, read again whenever the log changes. `error` when they couldn't be read. */
export function useDayLog(day: string) {
  const db = useDb();
  const { version } = useFoodLog();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; entries: LogEntry[]; error: boolean } | null>(
    null,
  );
  const key = `${day}#${version}#${attempt}`;

  useEffect(() => {
    let live = true;
    const done = (entries: LogEntry[], error: boolean) => {
      if (live) setLoaded({ key: `${day}#${version}#${attempt}`, entries, error });
    };
    getDay(db, day).then(
      (entries) => done(entries, false),
      () => done([], true),
    );
    return () => {
      live = false;
    };
  }, [db, day, version, attempt]);

  // Keep showing the last read while a newer one loads, unless the day itself changed.
  const sameDay = loaded?.key.startsWith(`${day}#`);
  return {
    entries: sameDay ? loaded!.entries : [],
    loading: loaded?.key !== key,
    /** This day has been read at least once (a newer read may still be on its way). */
    loaded: !!sameDay,
    error: !!sameDay && loaded!.error,
    retry: () => setAttempt(attempt + 1),
  };
}

/** Average calories a day over the logged days from `from` to `to`; null until read or if none. */
export function useAverageCalories(from: string, to: string) {
  const db = useDb();
  const { version } = useFoodLog();
  const [average, setAverage] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    dayNutrients(db, from, to)
      .then((days) => {
        if (!live) return;
        const total = days.reduce((sum, d) => sum + d.calories, 0);
        setAverage(days.length ? total / days.length : null);
      })
      // The week line is extra: if it can't be read, it simply doesn't show.
      .catch(() => live && setAverage(null));
    return () => {
      live = false;
    };
  }, [db, from, to, version]);

  return average;
}

/**
 * A read from the log that runs again whenever the log changes, or on `retry`. `key` says what's
 * read; `size` only how much of it (a bigger page keeps showing the rows already read).
 */
function useLogRead<T>(key: string, read: () => Promise<T[]>, size = '') {
  const db = useDb();
  const { version } = useFoodLog();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; rows: T[]; error: boolean } | null>(null);
  const current = `${key}#${size}#${version}#${attempt}`;

  useEffect(() => {
    let live = true;
    const done = (rows: T[], error: boolean) => {
      if (live) setLoaded({ key: current, rows, error });
    };
    read().then(
      (rows) => done(rows, false),
      () => done([], true),
    );
    return () => {
      live = false;
    };
    // `read` closes over `key` and `db`; the key says when it needs to run again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, current]);

  // Keep showing the last read while a newer one loads, unless what's asked for changed.
  const same = loaded?.key.startsWith(`${key}#`);
  return {
    days: same ? loaded!.rows : [],
    loading: loaded?.key !== current,
    error: !!same && loaded!.error,
    retry: () => setAttempt(attempt + 1),
  };
}

/** Calories and protein for each day with meals from `from` to `to`, oldest first. */
export function useDayNutrients(from: string, to: string) {
  const db = useDb();
  return useLogRead<DayNutrients>(`${from}..${to}`, () => dayNutrients(db, from, to));
}

/** Up to `limit` days before `before` that have meals, newest first. */
export function usePastDays(before: string, limit: number) {
  const db = useDb();
  return useLogRead<PastDay>(`<${before}`, () => pastDays(db, before, limit), String(limit));
}

/**
 * One logged meal, read again whenever the log changes: undefined while reading, null if it's
 * gone, and `error` when it couldn't be read.
 */
export function useEntry(id: string) {
  const db = useDb();
  const { version } = useFoodLog();
  const [state, setState] = useState<{ entry: LogEntry | null | undefined; error: boolean }>({
    entry: undefined,
    error: false,
  });

  useEffect(() => {
    let live = true;
    getEntry(db, id).then(
      (entry) => live && setState({ entry, error: false }),
      () => live && setState({ entry: null, error: true }),
    );
    return () => {
      live = false;
    };
  }, [db, id, version]);

  return state;
}

/** Protein eaten on `day` by the food log, read again whenever the log changes. */
export function useLoggedProtein(day: string) {
  const { entries, loading, loaded, error, retry } = useDayLog(day);
  return { eaten: dayTotals(entries).protein, loading, loaded, error, retry };
}
