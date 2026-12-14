import { useCallback, useSyncExternalStore } from 'react';

// One counter per table, bumped by every write to it. Screens that read a table re-read when its
// counter moves, and only then: a food log entry doesn't re-render the workouts.
const versions = new Map<string, number>();
const listeners = new Set<() => void>();

/** Tells every reader of these tables that they changed. Call after the write is stored. */
export function notifyChanged(tables: string[]): void {
  for (const table of tables) versions.set(table, (versions.get(table) ?? 0) + 1);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A number that changes whenever any of these tables does: a dependency for re-reading them. */
export function useDbVersion(tables: string[]): number {
  const key = tables.join(',');
  const read = useCallback(() => key.split(',').reduce((sum, table) => sum + (versions.get(table) ?? 0), 0), [key]);
  return useSyncExternalStore(subscribe, read, read);
}
