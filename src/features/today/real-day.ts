import type { TimeOfDay } from '@/features/onboarding/answers';
import type { Content, Equipment } from '@/features/workouts/content/types';
import type { ActivePlan } from '@/features/workouts/data/plan-repo';
import type { Schedule } from '@/features/workouts/domain/schedule';

import { workoutMinutes } from '@/features/workouts/domain/minutes';

import { MOCK_STEPS, PLAN, type RealWorkout, type Step, type StepId, type Week } from './day';
import type { Day } from './days';

/** The plan's next workout, ready for Today: what the card, the path and the preview show. */
export type NextWorkout = RealWorkout & { name: string };

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const KIT: Record<Equipment, string> = {
  dumbbells: 'dumbbells',
  barbell: 'a barbell',
  bench: 'a bench',
  'incline-bench': 'an incline bench',
  rack: 'a rack',
  cable: 'a cable machine',
  machine: 'machines',
  kettlebell: 'a kettlebell',
  bands: 'bands',
  'pullup-bar': 'a pull-up bar',
  bodyweight: '',
  other: 'other kit',
};

/** "a, b and c". */
const listed = (words: string[]) => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const range = (min: number, max: number) => (min === max ? String(min) : `${min}–${max}`);

/**
 * The next workout in the plan as Today shows it, or null with no plan. A member's first workout
 * ever is capped at `config.firstSessionMaxSets` sets, and its minutes follow.
 */
export function nextWorkoutOf(
  plan: Pick<ActivePlan, 'name' | 'workouts'> | null,
  schedule: Schedule,
  content: Content,
  first: boolean,
  /** Today's workout when it isn't the next one: the one already finished today. */
  workoutId: string | undefined = schedule.next?.id,
): NextWorkout | null {
  const workout = plan?.workouts.find((w) => w.id === workoutId);
  if (!plan || !workout) return null;
  const { firstSessionMaxSets } = content.config;
  const setsOf = (sets: number) => (first ? Math.min(sets, firstSessionMaxSets) : sets);
  const exercises = workout.exercises.map((e) => ({ ...e, info: content.exercise(e.exerciseId) }));
  const areas = [...new Set(exercises.flatMap((e) => (e.info ? [e.info.primary[0]] : [])))];
  const kit = [...new Set(exercises.flatMap((e) => e.info?.equipment ?? []))].map((item) => KIT[item]).filter(Boolean);
  const focus = listed(areas);
  return {
    workoutId: workout.id,
    name: workout.name,
    minutes: workoutMinutes(
      workout.exercises.map((e) => e.sets),
      content.config,
      first,
    ),
    focus: focus.charAt(0).toUpperCase() + focus.slice(1),
    chip: `${workout.exercises.length} exercise${workout.exercises.length === 1 ? '' : 's'} · ${plan.name}`,
    items: exercises.map((e) => ({
      name: e.info?.name ?? e.exerciseId,
      detail: `${setsOf(e.sets)} × ${range(e.repsMin, e.repsMax)}${e.info?.loadType === 'duration' ? ' s' : ''}`,
    })),
    need: kit.length ? `You'll need ${listed(kit)}.` : 'No equipment needed.',
  };
}

/** "18:00" as minutes since midnight. */
const minutesOf = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** A template step as it starts a real day: nothing done yet. */
const template = (id: StepId): Step => {
  const { doneAt: _doneAt, ...step } = MOCK_STEPS.find((s) => s.id === id)!;
  return step;
};

/**
 * Today from the real plan: the next workout on a chosen day, the week and streak from the
 * workouts done, and the points earned. Meals and the stretch keep the mockup's templates until
 * they're real too. The missed, back and paused cards are never set.
 */
export function realDay(input: {
  now: Date;
  schedule: Schedule;
  next: NextWorkout | null;
  /** When today's workout was finished, in minutes since midnight. */
  doneAt?: number;
  time: TimeOfDay;
  points: number;
  /** No workouts done yet: the first workout is capped and labelled as the first. */
  first: boolean;
  /** The plan started today: Today shows "Plan built" and a first day. */
  joinedToday: boolean;
  /** The plan started this week: there's no streak yet. */
  joinedThisWeek: boolean;
  /** Chosen training days, Monday-first. */
  daysChosen: number[];
  workoutTime: Record<TimeOfDay, string>;
}): Day {
  const { schedule, next, doneAt, first, daysChosen } = input;
  // A first day is the day the plan began.
  const firstDay = input.joinedToday;
  const chosen = schedule.isTrainingDay;

  const steps: Step[] = [template('breakfast'), template('dinner'), template('stretch')];
  // A workout step on a chosen day, or when one was done today anyway.
  if (next && (chosen || doneAt !== undefined)) {
    const workout = template('workout');
    steps.push({
      ...workout,
      plannedAt: minutesOf(input.workoutTime[input.time]),
      title: next.name,
      doneTitle: `${next.name} done`,
      detail: `${next.items.length} exercise${next.items.length === 1 ? '' : 's'} · ${next.minutes} min`,
      result: `${next.minutes} min`,
      doneDetail: `${next.items.length} exercises · ${next.minutes} min`,
      doneAt,
      ...(first ? { first: true } : {}),
      real: next,
    });
  }
  if (firstDay) steps.push(PLAN);
  steps.sort((a, b) => a.plannedAt - b.plannedAt);

  const doneDays = schedule.week.flatMap((day, index) => (day.state === 'done' ? [index] : []));
  const missed = schedule.week.flatMap((day, index) => (day.state === 'missed' ? [index] : []));
  const week: Week = {
    plan: daysChosen,
    // The streak before this week: the schedule counts this week once it's met.
    streak: Math.max(0, schedule.streak - (schedule.weekMet ? 1 : 0)),
    done: doneDays,
    missed,
    met: schedule.weekMet,
    ...(first && input.joinedThisWeek ? { first: true } : {}),
  };

  // Only before the first workout: once it's done, there's nothing to offer.
  const offer = firstDay && first && !chosen && next && schedule.nextDate;
  return {
    key: 'normal',
    name: 'Today',
    when: 'Now',
    steps,
    points: input.points,
    protein: 0,
    week,
    card: chosen || doneAt !== undefined || firstDay ? undefined : 'rest',
    ...(firstDay ? { first: true } : {}),
    ...(offer ? { firstOffer: { nextDay: WEEKDAYS[(schedule.nextDate!.getDay() + 6) % 7] } } : {}),
  };
}

