import type { Step, Week } from '@/features/today/day';
import { DAYS } from '@/features/today/days';
import type { CoachName } from '@/features/welcome/coach';

import { COACH_ORDER, LAUNCH, READ_IDS, READS, seriesOf, type ReadId } from './reads';

export type PickDay = { steps: Step[]; week: Week; paused: boolean };

type Picks = [ReadId, ReadId, ReadId];

/**
 * Three reads for the state of the day: the first for right now, then two up next. Workout and
 * recovery reads come before food, so Sage isn't always second.
 */
export function pickReads({ steps, week, paused }: PickDay): Picks {
  const workout = steps.find((step) => step.id === 'workout');
  const dinner = steps.find((step) => step.id === 'dinner');
  const food: ReadId = dinner?.doneAt !== undefined ? 'breakfasts' : 'protein';

  if (paused) return ['easy-stretch', 'rest-days', food];
  if (workout && workout.doneAt !== undefined && !workout.skipped) {
    return ['sore-or-hurt', food, 'rest-days'];
  }
  if (workout && workout.doneAt === undefined) {
    // A lighter comeback starts from the beginning: how heavy to start.
    const rex: ReadId = workout.lite || week.fresh ? 'how-heavy' : 'add-a-little';
    return [rex, 'bench-setup', 'machine-taken'];
  }
  // A rest day, or a workout that was skipped or hasn't been moved to today.
  return ['rest-days', 'easy-stretch', food];
}

/** The normal day's picks, for a For you page opened without any. */
export const DEFAULT_PICKS = pickReads({
  steps: DAYS.normal.steps,
  week: DAYS.normal.week,
  paused: false,
});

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
  if (queued && queued.date < date && isEligible(queued.id, input)) return queued.id;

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

export type CoachProgress = { total: number; done: number; next?: ReadId; nextIsNew: boolean };

/** How far through a coach's series: only reads that are out and fit count. */
export function coachProgress(coach: CoachName, input: PickInput): CoachProgress {
  const series = seriesOf(coach).filter((id) => isReleased(id, input.date) && fits(id, input.place));
  const next = series.find((id) => input.read[id] === undefined);
  return {
    total: series.length,
    done: series.filter((id) => input.read[id] !== undefined).length,
    next,
    nextIsNew: next ? isNew(next, input.date) : false,
  };
}
