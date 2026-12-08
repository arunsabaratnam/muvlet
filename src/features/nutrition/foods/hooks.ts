import { useEffect, useState } from 'react';

import { useFoodsDb } from './context';
import { getFood, searchFoods, toMatch } from './repo';
import type { Food, FoodHit } from './types';

/** How long typing pauses before a search runs. */
const DEBOUNCE_MS = 150;

type SearchStatus = 'idle' | 'searching' | 'done' | 'unavailable';

/** Foods matching what's typed. Results for an older query never replace a newer one. */
export function useFoodSearch(query: string): { hits: FoodHit[]; status: SearchStatus } {
  const db = useFoodsDb();
  const trimmed = query.trim();
  const searchable = toMatch(trimmed) !== null;
  const [found, setFound] = useState<{ query: string; hits: FoodHit[]; failed?: boolean }>({
    query: '',
    hits: [],
  });

  useEffect(() => {
    if (!db || !searchable) return;
    let live = true;
    const timer = setTimeout(() => {
      searchFoods(db, trimmed).then(
        (hits) => live && setFound({ query: trimmed, hits }),
        // A database that can't answer isn't "no match": say search isn't available.
        () => live && setFound({ query: trimmed, hits: [], failed: true }),
      );
    }, DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [db, trimmed, searchable]);

  if (db === null || (found.query === trimmed && found.failed)) return { hits: [], status: 'unavailable' };
  // Emoji or punctuation alone can't be searched, but they were typed: nothing matches them.
  if (!searchable) return { hits: [], status: trimmed ? 'done' : 'idle' };
  // While a new search runs, the last results stay up rather than flashing empty.
  return { hits: found.hits, status: found.query === trimmed ? 'done' : 'searching' };
}

/** One food: undefined while loading, null if it isn't in the database. */
export function useFood(id: string): Food | null | undefined {
  const db = useFoodsDb();
  const [loaded, setLoaded] = useState<{ id: string; food: Food | null } | null>(null);

  useEffect(() => {
    if (!db) return;
    let live = true;
    getFood(db, id).then(
      (food) => live && setLoaded({ id, food }),
      () => live && setLoaded({ id, food: null }),
    );
    return () => {
      live = false;
    };
  }, [db, id]);

  if (db === null) return null;
  return loaded?.id === id ? loaded.food : undefined;
}
