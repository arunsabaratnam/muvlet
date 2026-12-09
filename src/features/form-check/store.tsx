import {
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { useDb } from '@/lib/db/context';
import { getJson, setJson } from '@/lib/db/kv';

import type { CueId, Goal, MoveId } from './moves/types';
import type { Side } from './tracking';

export type RepRecord = { range: number; cues: CueId[] };
export type SetResult = {
  id: string;
  move: MoveId;
  side?: Side;
  goal: Goal;
  reps: number;
  holdSeconds?: number;
  records: RepRecord[];
  endedAt: number;
  hurt?: string;
  /** The counted reps, kept the first time the person corrects the count. */
  fixedFrom?: number;
};
export type VoiceMode = 'out-loud' | 'headphones' | 'off';
export type FormCheckSettings = {
  voice: VoiceMode;
  countAloud: boolean;
  lastSeconds: boolean;
  mutedCues: CueId[];
  legendSeen: boolean;
};

export const DEFAULT_SETTINGS: FormCheckSettings = {
  voice: 'out-loud',
  countAloud: true,
  lastSeconds: true,
  mutedCues: [],
  legendSeen: false,
};

const SETTINGS_KEY = 'formCheck.settings';
const RESULTS_KEY = 'formCheck.results';
const MAX_RESULTS = 200;

type FormCheckStore = {
  settings: FormCheckSettings;
  /** Each save writes first and changes state only once it's stored; it rejects if not. */
  saveSettings: (next: FormCheckSettings) => Promise<void>;
  /** Newest first, at most 200. */
  results: SetResult[];
  saveResult: (result: SetResult) => Promise<void>;
  /** Sets the rep count, keeping the counted reps as `fixedFrom` the first time. */
  fixReps: (id: string, reps: number) => Promise<void>;
  lastFor: (move: MoveId) => SetResult | undefined;
  /** The newest result for each move, newest first. */
  recent: (limit: number) => SetResult[];
  /** The set just finished, kept in memory even if saving it failed. */
  pending: SetResult | undefined;
  setPending: (result: SetResult | undefined) => void;
};

const Context = createContext<FormCheckStore | null>(null);

type Saved = {
  settings: FormCheckSettings;
  results: SetResult[];
  unread?: true;
};

export function FormCheckProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [pending, setPending] = useState<SetResult | undefined>();
  // What's stored right now, and a queue of saves: each runs after the one before it has settled
  // and reads `latest` only then, so saves fired together build on each other instead of
  // overwriting. A failed save rejects to its own caller and doesn't hold up the ones behind it.
  const latest = useRef<Saved | null>(null);
  const tail = useRef<Promise<unknown>>(Promise.resolve());
  const queued = <T,>(run: () => Promise<T>): Promise<T> => {
    const next = tail.current.then(run, run);
    tail.current = next.catch(() => {});
    return next;
  };

  useEffect(() => {
    let live = true;
    Promise.all([
      getJson<Partial<FormCheckSettings>>(db, SETTINGS_KEY),
      getJson<unknown>(db, RESULTS_KEY),
    ])
      .then(([settings, results]): Saved => ({
        settings: { ...DEFAULT_SETTINGS, ...settings },
        results: Array.isArray(results) ? (results as SetResult[]) : [],
      }))
      // A database that can't be read shouldn't stop the app, but saves must not write defaults
      // over what's really there.
      .catch((): Saved => ({
        settings: DEFAULT_SETTINGS,
        results: [],
        unread: true,
      }))
      .then((loaded) => {
        if (!live) return;
        latest.current = loaded;
        setSaved(loaded);
      });
    return () => {
      live = false;
    };
  }, [db]);

  if (!saved) return null;

  const base = (): Saved => {
    const now = latest.current ?? saved;
    if (now.unread)
      throw new Error(
        'Form check could not read what was saved, so it will not save over it',
      );
    return now;
  };

  const saveSettings = (settings: FormCheckSettings) =>
    queued(async () => {
      base();
      await setJson(db, SETTINGS_KEY, settings);
      latest.current = { ...latest.current!, settings };
      setSaved((was) => ({ ...was!, settings }));
    });

  const storeResults = async (results: SetResult[]) => {
    await setJson(db, RESULTS_KEY, results);
    latest.current = { ...latest.current!, results };
    setSaved((was) => ({ ...was!, results }));
  };

  const saveResult = (result: SetResult) =>
    queued(async () => {
      const rest = base().results.filter((r) => r.id !== result.id);
      const results = [result, ...rest]
        .sort((a, b) => b.endedAt - a.endedAt)
        .slice(0, MAX_RESULTS);
      await storeResults(results);
    });

  const fixReps = (id: string, reps: number) =>
    queued(async () => {
      const fix = (r: SetResult): SetResult => ({
        ...r,
        reps,
        fixedFrom: r.fixedFrom ?? r.reps,
      });
      const current = base();
      if (current.results.some((r) => r.id === id)) {
        await storeResults(
          current.results.map((r) => (r.id === id ? fix(r) : r)),
        );
      }
      setPending((was) => (was?.id === id ? fix(was) : was));
    });

  const lastFor = (move: MoveId) => saved.results.find((r) => r.move === move);

  const recent = (limit: number) => {
    const seen = new Set<MoveId>();
    const out: SetResult[] = [];
    for (const r of saved.results) {
      if (seen.has(r.move)) continue;
      seen.add(r.move);
      out.push(r);
      if (out.length >= limit) break;
    }
    return out;
  };

  return (
    <Context
      value={{
        settings: saved.settings,
        saveSettings,
        results: saved.results,
        saveResult,
        fixReps,
        lastFor,
        recent,
        pending,
        setPending,
      }}
    >
      {children}
    </Context>
  );
}

export function useFormCheck(): FormCheckStore {
  const store = use(Context);
  if (!store)
    throw new Error('useFormCheck must be used inside FormCheckProvider');
  return store;
}
