import { createContext, use, useState, type ReactNode } from 'react';

import type { ReadId } from './reads';

type SavedReads = {
  /** Newest first. */
  saved: ReadId[];
  isSaved: (id: ReadId) => boolean;
  toggle: (id: ReadId) => void;
};

const Saved = createContext<SavedReads | null>(null);

/** Reads saved from the bookmark on a read. Kept in memory, so they go when the app restarts. */
export function SavedReadsProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<ReadId[]>([]);
  const value: SavedReads = {
    saved,
    isSaved: (id) => saved.includes(id),
    toggle: (id) =>
      setSaved((now) => (now.includes(id) ? now.filter((each) => each !== id) : [id, ...now])),
  };
  return <Saved value={value}>{children}</Saved>;
}

export function useSavedReads(): SavedReads {
  const value = use(Saved);
  if (!value) throw new Error('useSavedReads needs a SavedReadsProvider above it');
  return value;
}
