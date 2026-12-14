import { mondayIndex } from './weekdays';

/** A finished workout, as the schedule needs it. Times are ISO strings. */
export type SessionSummary = {
  id: string;
  userWorkoutId: string | null;
  /** Null for a workout tried from another plan, or an empty one. */
  userProgramId: string | null;
  startedAt: string;
  finishedAt: string;
};

export type PlanWorkout = { id: string; position: number; name: string };

export type WeekDayState = { state: 'done' | 'planned' | 'missed' | 'rest'; today: boolean };

export type Schedule = {
  next: PlanWorkout | null;
  /** The day the next workout is on: today if it's a chosen day not yet trained. */
  nextDate: Date | null;
  isTrainingDay: boolean;
  doneToday: boolean;
  /** This week, Monday first. */
  week: WeekDayState[];
  /** Weeks in a row that hit the chosen number of days. */
  streak: number;
  /** This week already hit it (and so counts in `streak`). */
  weekMet: boolean;
  /** Each workout's last finish time. */
  lastDone: Record<string, string>;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** A local calendar day as YYYY-MM-DD. */
function dayKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const mondayOf = (date: Date) => addDays(startOfDay(date), -mondayIndex(date));

/**
 * What's next and how the week is going, from the plan and the workouts done. Workouts run in
 * order, not by date: the next one is whatever follows the last one finished on this plan, so a
 * missed day changes nothing. Each session belongs to the local day it started.
 */
export function schedule(input: {
  workouts: PlanWorkout[];
  userProgramId: string | null;
  days: number[];
  sessions: SessionSummary[];
  now: Date;
  /** When the plan started: chosen days before then aren't missed. */
  startedAt?: string | null;
}): Schedule {
  const { userProgramId, days, sessions, now } = input;
  const startDay = input.startedAt ? startOfDay(new Date(input.startedAt)).getTime() : -Infinity;
  const workouts = [...input.workouts].sort((a, b) => a.position - b.position);
  const newestFirst = [...sessions].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));

  // Next: after the last workout finished on this plan; the first if that one is gone or none yet.
  let next: PlanWorkout | null = workouts[0] ?? null;
  const last = newestFirst.find((s) => userProgramId !== null && s.userProgramId === userProgramId);
  const at = last ? workouts.findIndex((w) => w.id === last.userWorkoutId) : -1;
  if (at >= 0) next = workouts[(at + 1) % workouts.length];

  const trainedOn = new Set(sessions.map((s) => dayKey(new Date(s.startedAt))));
  const today = startOfDay(now);
  const doneToday = trainedOn.has(dayKey(today));
  const isTrainingDay = days.includes(mondayIndex(now));

  let nextDate: Date | null = null;
  for (let offset = 0; offset <= 7 && days.length; offset++) {
    const date = addDays(today, offset);
    if (days.includes(mondayIndex(date)) && !(offset === 0 && doneToday)) {
      nextDate = date;
      break;
    }
  }

  const monday = mondayOf(now);
  const week = [0, 1, 2, 3, 4, 5, 6].map((index): WeekDayState => {
    const date = addDays(monday, index);
    const isToday = dayKey(date) === dayKey(today);
    let state: WeekDayState['state'] = 'rest';
    if (trainedOn.has(dayKey(date))) state = 'done';
    else if (days.includes(index) && date.getTime() >= startDay) {
      state = date.getTime() < today.getTime() ? 'missed' : 'planned';
    }
    return { state, today: isToday };
  });

  // Streak: count back from this week (only once it's met) through each week that was met.
  const target = Math.max(1, days.length);
  const countIn = (start: Date) => {
    const end = addDays(start, 7).getTime();
    return sessions.filter((s) => {
      const t = new Date(s.startedAt).getTime();
      return t >= start.getTime() && t < end;
    }).length;
  };
  const weekMet = countIn(monday) >= target;
  let streak = weekMet ? 1 : 0;
  for (let back = 1; ; back++) {
    const start = new Date(monday.getTime() - back * 7 * DAY_MS);
    const weekStart = mondayOf(new Date(start.getTime() + DAY_MS / 2));
    if (countIn(weekStart) < target) break;
    streak++;
  }

  const lastDone: Record<string, string> = {};
  for (const s of newestFirst) {
    if (s.userWorkoutId && !(s.userWorkoutId in lastDone)) lastDone[s.userWorkoutId] = s.finishedAt;
  }

  return { next, nextDate, isTrainingDay, doneToday, week, streak, weekMet, lastDone };
}
