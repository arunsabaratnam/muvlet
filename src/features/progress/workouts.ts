import { dateOf, dayKey, mockHistory, mondayOf, shortDate, type Session } from './history';

/*
 * The workouts you did and the PRs they set. Sets aren't logged yet, so these are sample
 * workouts built from the sample history, which keeps their days in step with the 16-week grid.
 * Once workouts are logged, mockWorkouts is replaced and nothing else changes.
 */

/** A best on one exercise. `short` is the name that fits on a chip. */
export type Lift = { exercise: string; short: string; value: string };

export type Workout = {
  /** The local date as YYYY-MM-DD. */
  day: string;
  kind: 'push' | 'pull' | 'legs';
  title: string;
  minutes: number;
  exercises: number;
  /** A PR set in this workout, if any. */
  pr?: Lift;
};

export type PR = Lift & { day: string };

const PLANS = {
  push: { title: 'Push Day A', minutes: 45 },
  pull: { title: 'Pull Day A', minutes: 40 },
  legs: { title: 'Legs Day A', minutes: 45 },
};

// The newest workout of each kind set the first PR, the one before it the second.
const SAMPLE_PRS: Record<Workout['kind'], Lift[]> = {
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

/** How many weeks of workouts the sample keeps: this week and the two before. */
const WEEKS_SHOWN = 3;

/** Sample workouts, newest first: the push, pull and legs days of the last three weeks. */
export function mockWorkouts(now: Date): Workout[] {
  const from = mondayOf(now);
  from.setDate(from.getDate() - (WEEKS_SHOWN - 1) * 7);
  const first = dayKey(from);
  const seen = { push: 0, pull: 0, legs: 0 };

  return mockHistory(now)
    .filter(
      (session): session is Session & { kind: Workout['kind'] } =>
        session.kind !== 'stretch' && session.day >= first,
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
    .flatMap((workout) => (workout.pr ? [{ ...workout.pr, day: workout.day }] : []))
    .sort((a, b) => b.day.localeCompare(a.day));
}
