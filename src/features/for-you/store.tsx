import { createContext, use, useMemo, useReducer, type ReactNode } from 'react';

import type { CoachName } from '@/features/welcome/coach';

import {
  availableSeries,
  coachProgress,
  dayKey,
  nextRelease,
  pickRead,
  type CoachProgress,
  type DayState,
  type ForYouState,
  type PickInput,
} from './pick';
import type { ReadId } from './reads';

/** The day Today reports: its date, what kind of day it is, and whether it's the first. */
export type Day = { date: string; state: DayState; first: boolean };

/** Today's one card: a read (done once read), or nothing left to read. */
export type TodayCard =
  | { kind: 'read'; id: ReadId; done: boolean }
  | { kind: 'caught-up'; next: string | null };

type ForYou = {
  day: Day;
  today: TodayCard;
  progress: (coach: CoachName) => CoachProgress;
  /** A coach's reads that are out and fit, in order. */
  series: (coach: CoachName) => ReadId[];
  isRead: (id: ReadId) => boolean;
  /** Newest first. */
  saved: ReadId[];
  isSaved: (id: ReadId) => boolean;
  toggleSaved: (id: ReadId) => void;
  setDay: (day: Day) => void;
  /** A read was opened. Today's read stays today's once opened. */
  open: (id: ReadId) => void;
  markRead: (id: ReadId) => void;
  /** Ask picked this read for the next day. */
  queue: (id: ReadId) => void;
};

type State = ForYouState & { saved: ReadId[]; day: Day };
type Initial = Partial<State>;

type Action =
  | { type: 'day'; day: Day }
  | { type: 'open'; id: ReadId }
  | { type: 'read'; id: ReadId }
  | { type: 'queue'; id: ReadId }
  | { type: 'save'; id: ReadId };

const inputOf = (state: State): PickInput => ({ ...state, ...state.day });

/** Opening or reading today's read keeps it today's for the rest of the day. */
function fix(state: State, id: ReadId): State {
  const { date } = state.day;
  if (pickRead(inputOf(state)) !== id) return state;
  if (state.opened?.date === date && state.opened.id === id) return state;
  return { ...state, opened: { date, id } };
}

function reduce(state: State, action: Action): State {
  switch (action.type) {
    case 'day': {
      const { day } = state;
      const next = action.day;
      if (day.date === next.date && day.state === next.state && day.first === next.first) {
        return state;
      }
      // A new day: remember the read the last one showed, so another coach gets a turn.
      const shown = next.date !== day.date ? pickRead(inputOf(state)) : null;
      const history = shown
        ? [
            ...state.history.filter((each) => each.date !== day.date),
            { date: day.date, id: shown },
          ].sort((a, b) => a.date.localeCompare(b.date))
        : state.history;
      return { ...state, day: next, history };
    }
    case 'open':
      return fix(state, action.id);
    case 'read': {
      const fixed = fix(state, action.id);
      if (fixed.read[action.id] !== undefined) return fixed;
      return { ...fixed, read: { ...fixed.read, [action.id]: state.day.date } };
    }
    case 'queue':
      return { ...state, queued: { date: state.day.date, id: action.id } };
    case 'save': {
      const { saved } = state;
      return {
        ...state,
        saved: saved.includes(action.id)
          ? saved.filter((each) => each !== action.id)
          : [action.id, ...saved],
      };
    }
  }
}

const Store = createContext<ForYou | null>(null);

/**
 * What's been read, saved, opened and asked, and the day Today reports. Kept in memory, so it
 * starts over when the app restarts.
 */
export function ForYouProvider({ children, initial = {} }: { children: ReactNode; initial?: Initial }) {
  const [state, dispatch] = useReducer(reduce, initial, (start: Initial): State => ({
    day: start.day ?? { date: dayKey(new Date()), state: 'to-come', first: false },
    read: start.read ?? {},
    history: start.history ?? [],
    opened: start.opened,
    queued: start.queued,
    saved: start.saved ?? [],
  }));

  // The actions only dispatch, so they stay the same from render to render.
  const actions = useMemo(
    () => ({
      toggleSaved: (id: ReadId) => dispatch({ type: 'save', id }),
      setDay: (day: Day) => dispatch({ type: 'day', day }),
      open: (id: ReadId) => dispatch({ type: 'open', id }),
      markRead: (id: ReadId) => dispatch({ type: 'read', id }),
      queue: (id: ReadId) => dispatch({ type: 'queue', id }),
    }),
    [],
  );

  const value = useMemo<ForYou>(() => {
    const input = inputOf(state);
    const pick = pickRead(input);
    return {
      ...actions,
      day: state.day,
      today: pick
        ? { kind: 'read', id: pick, done: state.read[pick] !== undefined }
        : { kind: 'caught-up', next: nextRelease(state.day.date) },
      progress: (coach) => coachProgress(coach, input),
      series: (coach) => availableSeries(coach, input),
      isRead: (id) => state.read[id] !== undefined,
      saved: state.saved,
      isSaved: (id) => state.saved.includes(id),
    };
  }, [state, actions]);

  return <Store value={value}>{children}</Store>;
}

export function useForYou(): ForYou {
  const value = use(Store);
  if (!value) throw new Error('useForYou needs a ForYouProvider above it');
  return value;
}
