import { useEffect, useState } from 'react';

import type { Db } from '@/lib/db/types';

import { useFoodsDb } from '../foods/context';
import { getFoodsById } from '../foods/repo';

import { readyRecipe, type ReadyRecipe } from './recipe';
import { RECIPES } from './recipes';

// Worked out once per food database: the recipes never change while the app runs.
const loaded = new WeakMap<Db, Promise<ReadyRecipe[]>>();

function load(db: Db) {
  let recipes = loaded.get(db);
  if (!recipes) {
    recipes = getFoodsById(
      db,
      RECIPES.flatMap((recipe) => recipe.ingredients.map((i) => i.foodId)),
    ).then((foods) =>
      RECIPES.map((recipe) => readyRecipe(recipe, foods)).filter((r): r is ReadyRecipe => !!r),
    );
    // A read that fails can be tried again next time.
    recipes.catch(() => loaded.delete(db));
    loaded.set(db, recipes);
  }
  return recipes;
}

type Status = 'loading' | 'ready' | 'unavailable';

/** The recipes with their numbers from the food database; 'unavailable' if it can't be read. */
export function useRecipes(): { recipes: ReadyRecipe[]; status: Status } {
  const db = useFoodsDb();
  const [state, setState] = useState<{ db: Db; recipes: ReadyRecipe[] | null } | null>(null);

  useEffect(() => {
    if (!db) return;
    let live = true;
    load(db).then(
      (recipes) => live && setState({ db, recipes }),
      () => live && setState({ db, recipes: null }),
    );
    return () => {
      live = false;
    };
  }, [db]);

  if (db === undefined) return { recipes: [], status: 'loading' };
  if (db === null) return { recipes: [], status: 'unavailable' };
  if (state?.db !== db) return { recipes: [], status: 'loading' };
  return state.recipes ? { recipes: state.recipes, status: 'ready' } : { recipes: [], status: 'unavailable' };
}
