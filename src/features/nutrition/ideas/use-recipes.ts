import { useEffect, useState } from 'react';

import type { Db } from '@/lib/db/types';

import { useFoodsDb } from '../foods/context';
import { getFoodsById } from '../foods/repo';

import { QUICK_PROTEIN, quickRecipe } from './quick-protein';
import { readyRecipe, type Recipe, type ReadyRecipe } from './recipe';
import { RECIPES } from './recipes';

type Ideas = { recipes: ReadyRecipe[]; quick: ReadyRecipe[] };

// Worked out once per food database: the recipes never change while the app runs.
const loaded = new WeakMap<Db, Promise<Ideas>>();
const QUICK = QUICK_PROTEIN.map(quickRecipe);

function load(db: Db) {
  let ideas = loaded.get(db);
  if (!ideas) {
    const ids = [...RECIPES, ...QUICK].flatMap((recipe) => recipe.ingredients.map((i) => i.foodId));
    ideas = getFoodsById(db, ids).then((foods) => {
      const ready = (list: Recipe[]) =>
        list.map((recipe) => readyRecipe(recipe, foods)).filter((r): r is ReadyRecipe => !!r);
      return { recipes: ready(RECIPES), quick: ready(QUICK) };
    });
    // A read that fails can be tried again next time.
    ideas.catch(() => loaded.delete(db));
    loaded.set(db, ideas);
  }
  return ideas;
}

type Status = 'loading' | 'ready' | 'unavailable';

const NONE: Ideas = { recipes: [], quick: [] };

/**
 * The recipes and Quick protein foods with their numbers from the food database; 'unavailable'
 * if it can't be read.
 */
export function useRecipes(): Ideas & { status: Status } {
  const db = useFoodsDb();
  const [state, setState] = useState<{ db: Db; ideas: Ideas | null } | null>(null);

  useEffect(() => {
    if (!db) return;
    let live = true;
    load(db).then(
      (ideas) => live && setState({ db, ideas }),
      () => live && setState({ db, ideas: null }),
    );
    return () => {
      live = false;
    };
  }, [db]);

  if (db === undefined) return { ...NONE, status: 'loading' };
  if (db === null) return { ...NONE, status: 'unavailable' };
  if (state?.db !== db) return { ...NONE, status: 'loading' };
  return state.ideas ? { ...state.ideas, status: 'ready' } : { ...NONE, status: 'unavailable' };
}
