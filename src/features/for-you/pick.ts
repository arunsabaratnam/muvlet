import type { Step } from '@/features/today/day';
import type { CoachName } from '@/features/welcome/coach';

import { COACH_ORDER, LAUNCH, READ_IDS, READS, seriesOf, type ReadId } from './reads';

/*
 * One read a day, from the coach series. The day decides which coach speaks, and that coach's
 * next unread read fills the slot.
 */

export type DayState = 'to-come' | 'done' | 'rest' | 'paused';

/** What kind of day it is. A skipped workout counts as a day without one. */
export function dayStateOf(steps: Step[], paused: boolean): DayState {
  if (paused) return 'paused';
  const workout = steps.find((step) => step.id === 'workout');
  if (!workout || workout.skipped) return 'rest';
  return workout.doneAt === undefined ? 'to-come' : 'done';
}

/** A day as its local date, YYYY-MM-DD. */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** What's been read, shown, opened and asked, by day. */
export type ForYouState = {
  /** The day each read was read. */
  read: Partial<Record<ReadId, string>>;
  /** The read shown on each day, oldest first. */
  history: { date: string; id: ReadId }[];
  /** Opened from today's card, which fixes it for that day. */
  opened?: { date: string; id: ReadId };
  /** Picked by a question in Ask, for the next day. */
  queued?: { date: string; id: ReadId };
};

export type PickInput = ForYouState & {
  date: string;
  state: DayState;
  first: boolean;
  /** Where the user trains. */
  place?: 'gym' | 'home';
};

/** Which coach speaks first on each kind of day. */
const COACHES_FOR: Record<DayState, CoachName[]> = {
  'to-come': ['axel', 'rex', 'sage', 'luna'],
  done: ['luna', 'sage', 'rex', 'axel'],
  rest: ['sage', 'luna', 'rex', 'axel'],
  paused: ['luna', 'sage'],
};

const isReleased = (id: ReadId, date: string) => READS[id].releasedOn <= date;
const fits = (id: ReadId, place: 'gym' | 'home' = 'gym') =>
  READS[id].place === 'any' || READS[id].place === place;

/** Unread, out, and right for where the user trains. */
export function isEligible(id: ReadId, input: PickInput): boolean {
  return input.read[id] === undefined && isReleased(id, input.date) && fits(id, input.place);
}

/** Today's read, or null when everything is read. */
export function pickRead(input: PickInput): ReadId | null {
  const { date, opened, queued, history, state, first } = input;
  if (opened?.date === date) return opened.id;
  if (first && isEligible('how-heavy', input)) return 'how-heavy';
  // A read Ask picked gets one day: once shown and left unread, the day chooses again.
  const hadItsDay = queued
    ? history.some((shown) => shown.id === queued.id && shown.date > queued.date && shown.date < date)
    : false;
  if (queued && queued.date < date && !hadItsDay && isEligible(queued.id, input)) return queued.id;

  // The day's coaches first, then anyone else, so nothing is left unread.
  const preferred = COACHES_FOR[state];
  const coaches = [...preferred, ...COACH_ORDER.filter((coach) => !preferred.includes(coach))];
  const options = coaches
    .map((coach) => ({ coach, id: seriesOf(coach).find((id) => isEligible(id, input)) }))
    .filter((option): option is { coach: CoachName; id: ReadId } => option.id !== undefined);
  if (!options.length) return null;

  // Yesterday's coach steps aside when someone else has something.
  const last = history.filter((shown) => shown.date < date).at(-1);
  const lastCoach = last ? READS[last.id].coach : undefined;
  return (options.find((option) => option.coach !== lastCoach) ?? options[0]).id;
}

const MS_A_DAY = 24 * 60 * 60 * 1000;
const toDate = (key: string) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
};

/** Out after launch, within the last week. */
export function isNew(id: ReadId, date: string): boolean {
  const { releasedOn } = READS[id];
  if (releasedOn <= LAUNCH || releasedOn > date) return false;
  return Math.round((toDate(date).getTime() - toDate(releasedOn).getTime()) / MS_A_DAY) < 7;
}

/** The next day new reads come out, if one is planned. */
export function nextRelease(date: string): string | null {
  const later = READ_IDS.map((id) => READS[id].releasedOn).filter((day) => day > date);
  return later.length ? later.sort()[0] : null;
}

export type CoachProgress = {
  total: number;
  done: number;
  /** The first unread read in the series. */
  next?: ReadId;
  /** An unread read that came out this week, wherever it sits in the series. */
  fresh?: ReadId;
};

/** A coach's reads that are out and fit where the user trains, in order. */
export function availableSeries(coach: CoachName, input: PickInput): ReadId[] {
  return seriesOf(coach).filter((id) => isReleased(id, input.date) && fits(id, input.place));
}

/** How far through a coach's series: only reads that are out and fit count. */
export function coachProgress(coach: CoachName, input: PickInput): CoachProgress {
  const series = availableSeries(coach, input);
  const unread = series.filter((id) => input.read[id] === undefined);
  const progress: CoachProgress = { total: series.length, done: series.length - unread.length };
  if (unread[0]) progress.next = unread[0];
  const fresh = unread.find((id) => isNew(id, input.date));
  if (fresh) progress.fresh = fresh;
  return progress;
}
