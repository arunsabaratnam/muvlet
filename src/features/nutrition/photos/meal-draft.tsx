import { createContext, use, useRef, useState, type ReactNode } from 'react';

import type { LogItem, NewItem } from '../log/types';

type MealDraft = {
  /** Foods for a meal not logged yet, with stand-in ids (`draft-1`, …). */
  items: LogItem[];
  add: (item: NewItem) => void;
  update: (items: LogItem[]) => void;
  clear: () => void;
};

const Context = createContext<MealDraft | null>(null);

/**
 * The foods of a photo meal while it's being put together. It sits around the logging screens,
 * so Search and a food's page can add to it before the meal is logged.
 */
export function MealDraftProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<LogItem[]>([]);
  const added = useRef(0);

  const draft: MealDraft = {
    items,
    add: (item) => {
      added.current += 1;
      const id = `draft-${added.current}`;
      setItems((current) => [...current, { ...item, id, entryId: '' }]);
    },
    update: setItems,
    clear: () => setItems([]),
  };

  return <Context value={draft}>{children}</Context>;
}

export function useMealDraft(): MealDraft {
  const draft = use(Context);
  if (!draft) throw new Error('useMealDraft must be used inside MealDraftProvider');
  return draft;
}

/** The draft, or null outside the logging screens. */
export function useOptionalMealDraft(): MealDraft | null {
  return use(Context);
}
