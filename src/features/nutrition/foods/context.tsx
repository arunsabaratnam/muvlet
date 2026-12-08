import { createContext, use } from 'react';

import type { Db } from '@/lib/db/types';

/** The read-only food database: undefined while it opens, null if it couldn't. */
export const FoodsContext = createContext<Db | null | undefined>(undefined);

export function useFoodsDb() {
  return use(FoodsContext);
}
