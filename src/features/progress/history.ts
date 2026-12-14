import type { Content } from '@/features/workouts/content/types';
import { sessionKind, type LoggedSession } from '@/features/workouts/domain/history';

/*
 * What you trained, day by day, from the workouts saved on the phone (historyFrom). mockHistory
 * is the sample the screen's own tests draw.
 */

export type Kind = 'push' | 'pull' | 'legs' | 'upper' | 'full' | 'stretch';

/** One day's training. `day` is the local date as YYYY-MM-DD. */
export type Session = { day: string; kind: Kind };

export const KINDS: Kind[] = ['push', 'pull', 'legs', 'upper', 'full', 'stretch'];

/** Each finished workout as a day coloured by what it trained, oldest first. */
export function historyFrom(sessions: LoggedSession[], content: Content): Session[] {
  return [...sessions]
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .map((session) => ({ day: dayKey(new Date(session.startedAt)), kind: sessionKind(session, content) }));
}

export function dayKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The Monday at the start of this date's week, at midnight. */
export function mondayOf(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const WEEKDAYS = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ');

/** The local midnight a YYYY-MM-DD key stands for. */
export function dateOf(day: string) {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

/** A day as "Nov 30". */
export function shortDate(day: string) {
  const date = dateOf(day);
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

/** A day as "Mon, Nov 30". */
export function shortDay(day: string) {
  return `${WEEKDAYS[dateOf(day).getDay()]}, ${shortDate(day)}`;
}

// 16 weeks, oldest first, Monday to Sunday: P push, U pull, L legs, S stretch or walk, . nothing.
// Push, pull and legs on Monday, Wednesday and Friday, stretches between, and two quiet weeks.
const WEEKS = [
  'PSU.LS.',
  'PSUSL..',
  'P.USLS.',
  'PSU.L.S',
  'PSUS.S.',
  '.S...S.',
  'PSUSLS.',
  'P.U.LS.',
  'PSUSL.S',
  '..S..S.',
  'PSU.LS.',
  'PSUSLS.',
  'P.USL..',
  'PSUSLS.',
  'PSU.L..',
  'PSUSLS.',
];
const LETTERS: Record<string, Kind> = { P: 'push', U: 'pull', L: 'legs', S: 'stretch' };

/** Sample history for the 16 weeks up to `now`. Days after today are left empty. */
export function mockHistory(now: Date): Session[] {
  const first = mondayOf(now);
  first.setDate(first.getDate() - (WEEKS.length - 1) * 7);
  const today = dayKey(now);
  const sessions: Session[] = [];
  WEEKS.forEach((week, w) => {
    [...week].forEach((letter, d) => {
      const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() + w * 7 + d);
      const day = dayKey(date);
      if (LETTERS[letter] && day <= today) sessions.push({ day, kind: LETTERS[letter] });
    });
  });
  return sessions;
}
