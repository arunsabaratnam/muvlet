import { createContext, use, useState, type ReactNode } from 'react';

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

type Initial = Partial<ForYouState & { saved: ReadId[]; day: Day }>;

const Store = createContext<ForYou | null>(null);

/**
 * What's been read, saved, opened and asked, and the day Today reports. Kept in memory, so it
 * starts over when the app restarts.
 */
export function ForYouProvider({ children, initial = {} }: { children: ReactNode; initial?: Initial }) {
  const [day, setDayState] = useState<Day>(
    initial.day ?? { date: dayKey(new Date()), state: 'to-come', first: false },
  );
  const [read, setRead] = useState(initial.read ?? {});
  const [history, setHistory] = useState(initial.history ?? []);
  const [opened, setOpened] = useState(initial.opened);
  const [queued, setQueued] = useState(initial.queued);
  const [saved, setSaved] = useState<ReadId[]>(initial.saved ?? []);

  const input: PickInput = { ...day, read, history, opened, queued };
  const pick = pickRead(input);

  // Opening today's read keeps it today's for the rest of the day.
  const fix = (id: ReadId) => {
    if (id === pick && (opened?.date !== day.date || opened.id !== id)) {
      setOpened({ date: day.date, id });
    }
  };

  const value: ForYou = {
    day,
    today: pick
      ? { kind: 'read', id: pick, done: read[pick] !== undefined }
      : { kind: 'caught-up', next: nextRelease(day.date) },
    progress: (coach) => coachProgress(coach, input),
    series: (coach) => availableSeries(coach, input),
    isRead: (id) => read[id] !== undefined,
    saved,
    isSaved: (id) => saved.includes(id),
    toggleSaved: (id) =>
      setSaved((now) => (now.includes(id) ? now.filter((each) => each !== id) : [id, ...now])),
    setDay: (next) => {
      // A new day: remember the read the last one showed, so another coach gets a turn.
      if (next.date !== day.date && pick) {
        const shown = { date: day.date, id: pick };
        setHistory((now) =>
          [...now.filter((each) => each.date !== shown.date), shown].sort((a, b) =>
            a.date.localeCompare(b.date),
          ),
        );
      }
      setDayState((now) =>
        now.date === next.date && now.state === next.state && now.first === next.first ? now : next,
      );
    },
    open: fix,
    markRead: (id) => {
      setRead((now) => (now[id] !== undefined ? now : { ...now, [id]: day.date }));
      fix(id);
    },
    queue: (id) => setQueued({ date: day.date, id }),
  };
  return <Store value={value}>{children}</Store>;
}

export function useForYou(): ForYou {
  const value = use(Store);
  if (!value) throw new Error('useForYou needs a ForYouProvider above it');
  return value;
}
