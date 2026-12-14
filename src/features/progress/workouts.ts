import type { Content } from '@/features/workouts/content/types';
import { displayWeight, sessionKind, type Best, type LoggedSession, type LoggedSet } from '@/features/workouts/domain/history';

import { dateOf, dayKey, mockHistory, mondayOf, shortDate, type Kind, type Session } from './history';

/*
 * The workouts you did and the PRs they set, from the sessions saved on the phone
 * (workoutsFrom). mockWorkouts is the sample the screens' own tests draw.
 */

/** A best on one exercise. `short` is the name that fits on a chip. */
export type Lift = { exercise: string; short: string; value: string };

export type Workout = {
  /** The saved session's id, unique even when two workouts share a day. */
  id?: string;
  /** The local date as YYYY-MM-DD. */
  day: string;
  kind: Exclude<Kind, 'stretch'>;
  title: string;
  minutes: number;
  exercises: number;
  /** A PR set in this workout, if any: the first of `prs`. */
  pr?: Lift;
  /** Every PR set in this workout. */
  prs?: Lift[];
};

export type PR = Lift & { day: string; id: string };

const PLANS = {
  push: { title: 'Push Day A', minutes: 45 },
  pull: { title: 'Pull Day A', minutes: 40 },
  legs: { title: 'Legs Day A', minutes: 45 },
};

// The newest workout of each kind set the first PR, the one before it the second.
const SAMPLE_PRS: Record<'push' | 'pull' | 'legs', Lift[]> = {
  push: [
    { exercise: 'Dumbbell bench press', short: 'Bench', value: '35 lb × 8' },
    { exercise: 'Seated shoulder press', short: 'Shoulder press', value: '20 lb × 10' },
  ],
  pull: [
    { exercise: 'Lat pulldown', short: 'Lat pulldown', value: '70 lb × 10' },
    { exercise: 'Seated cable row', short: 'Cable row', value: '60 lb × 10' },
  ],
  legs: [
    { exercise: 'Goblet squat', short: 'Goblet squat', value: '30 lb × 12' },
    { exercise: 'Leg press', short: 'Leg press', value: '140 lb × 10' },
  ],
};

const weightKey = (kg: number) => Math.round(kg * 100);
const counts = (s: LoggedSet) => s.doneAt !== null && s.kind !== 'warmup' && s.weightKg !== null && s.reps !== null;

/**
 * Each session's new bests, by the same rules as the Finish screen's `bests` (a heavier weight
 * than ever, or more reps at a weight lifted before; nothing the first time), in one pass from
 * the oldest session, keeping each exercise's records as it goes.
 */
function bestsOverHistory(sessions: LoggedSession[]): Map<string, Best[]> {
  const heaviest = new Map<string, number>();
  const repsAt = new Map<string, Map<number, number>>();
  const found = new Map<string, Best[]>();
  for (const session of [...sessions].sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))) {
    const sets = session.sets.filter(counts);
    const list: Best[] = [];
    for (const exerciseId of [...new Set(sets.map((s) => s.exerciseId))]) {
      const before = heaviest.get(exerciseId);
      if (before === undefined) continue;
      const mine = sets.filter((s) => s.exerciseId === exerciseId);
      const top = mine.reduce((a, b) => (b.weightKg! > a.weightKg! || (b.weightKg === a.weightKg && b.reps! > a.reps!) ? b : a));
      if (top.weightKg! > before) {
        list.push({ exerciseId, type: 'heaviest', weightKg: top.weightKg!, reps: top.reps! });
        continue;
      }
      const reps = repsAt.get(exerciseId)!;
      const better = mine
        .filter((s) => reps.has(weightKey(s.weightKg!)) && s.reps! > reps.get(weightKey(s.weightKg!))!)
        .sort((a, b) => b.weightKg! - a.weightKg! || b.reps! - a.reps!)[0];
      if (better) list.push({ exerciseId, type: 'most-reps', weightKg: better.weightKg!, reps: better.reps! });
    }
    found.set(session.id, list);
    // Then this session joins the records the next ones are judged against.
    for (const s of sets) {
      heaviest.set(s.exerciseId, Math.max(heaviest.get(s.exerciseId) ?? -Infinity, s.weightKg!));
      const reps = repsAt.get(s.exerciseId) ?? new Map<number, number>();
      reps.set(weightKey(s.weightKg!), Math.max(reps.get(weightKey(s.weightKg!)) ?? 0, s.reps!));
      repsAt.set(s.exerciseId, reps);
    }
  }
  return found;
}

/**
 * Finished workouts, newest first, each with what it trained, how long it took, how many
 * exercises, and the new bests it set (judged against the workouts before it).
 */
export function workoutsFrom(sessions: LoggedSession[], content: Content, unit: 'lb' | 'kg' = 'lb'): Workout[] {
  const bestsBySession = bestsOverHistory(sessions);
  return [...sessions]
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .map((session) => {
      const kind = sessionKind(session, content);
      const prs = (bestsBySession.get(session.id) ?? []).map((best) => {
        const name = content.exercise(best.exerciseId)?.name ?? best.exerciseId;
        return { exercise: name, short: name, value: `${displayWeight(best.weightKg, unit, unit)} ${unit} × ${best.reps}` };
      });
      return {
        id: session.id,
        day: dayKey(new Date(session.startedAt)),
        kind: kind === 'stretch' ? 'full' : kind,
        title: session.name,
        minutes: Math.max(1, Math.round((Date.parse(session.finishedAt) - Date.parse(session.startedAt)) / 60_000)),
        exercises: new Set(session.sets.map((s) => s.exercisePosition)).size,
        ...(prs.length ? { pr: prs[0], prs } : {}),
      };
    });
}

/** How many weeks of workouts the sample keeps: this week and the two before. */
const WEEKS_SHOWN = 3;

/** Sample workouts, newest first: the push, pull and legs days of the last three weeks. */
export function mockWorkouts(now: Date): Workout[] {
  const from = mondayOf(now);
  from.setDate(from.getDate() - (WEEKS_SHOWN - 1) * 7);
  const first = dayKey(from);
  const seen: Record<string, number> = { push: 0, pull: 0, legs: 0 };

  return mockHistory(now)
    .filter(
      (session): session is Session & { kind: 'push' | 'pull' | 'legs' } =>
        (session.kind === 'push' || session.kind === 'pull' || session.kind === 'legs') && session.day >= first,
    )
    .reverse()
    .map(({ day, kind }) => {
      const pr = SAMPLE_PRS[kind][seen[kind]++];
      return { day, kind, ...PLANS[kind], exercises: 5, ...(pr ? { pr } : {}) };
    });
}

/** "Nov 23 to 29", or "Nov 30 to Dec 6" when the week crosses a month. */
function weekLabel(monday: Date) {
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const end =
    sunday.getMonth() === monday.getMonth() ? String(sunday.getDate()) : shortDate(dayKey(sunday));
  return `${shortDate(dayKey(monday))} to ${end}`;
}

/** Workouts grouped by week, newest week first. Weeks with no workouts are left out. */
export function weeksOf(workouts: Workout[], now: Date) {
  const thisWeek = dayKey(mondayOf(now));
  const weeks = new Map<string, Workout[]>();
  for (const workout of [...workouts].sort((a, b) => b.day.localeCompare(a.day))) {
    const key = dayKey(mondayOf(dateOf(workout.day)));
    weeks.set(key, [...(weeks.get(key) ?? []), workout]);
  }
  return [...weeks].map(([key, inWeek]) => ({
    label: key === thisWeek ? 'This week' : weekLabel(dateOf(key)),
    workouts: inWeek,
  }));
}

/** The PRs these workouts set, newest first. */
export function prsFrom(workouts: Workout[]): PR[] {
  return workouts
    .flatMap((workout) =>
      (workout.prs ?? (workout.pr ? [workout.pr] : [])).map((pr) => ({
        ...pr,
        day: workout.day,
        id: `${workout.id ?? workout.day}:${pr.exercise}`,
      })),
    )
    .sort((a, b) => b.day.localeCompare(a.day));
}
