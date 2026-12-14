import type { Content, Exercise, Program, Slot } from '../content/types';
import type { Profile } from './profile';
import type { Reason } from './reasons';
import { avoids, fits, suits } from './tags';

/** One exercise in a workout, with its targets. */
export type PlanExercise = {
  exerciseId: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSeconds: number;
};

export type BuiltWorkout = { name: string; short: string; exercises: PlanExercise[] };

/** A plan filled in for one person, ready to save as their own rows. */
export type BuiltPlan = {
  programId: string;
  name: string;
  contentVersion: number;
  reasons: Reason[];
  workouts: BuiltWorkout[];
};

/**
 * The exercise for a slot (spec §3). Limits come before level, and level before staying in the
 * slot's list: its choices that fit the kit, limits and level; then its choices a level up (tagged
 * "New move"); then any exercise with the same movement, the same two ways; then, only when
 * nothing avoids the limits, its choices and then the movement on kit alone (tagged "go easy").
 * Undefined when nothing fits the kit.
 */
export function fillSlot(slot: Slot, profile: Profile, content: Content, used: Set<string> = new Set()): Exercise | undefined {
  // An exercise already in this workout isn't offered twice.
  const fresh = (e: Exercise | undefined): e is Exercise => !!e && !used.has(e.id);
  const choices = slot.choices.map((id) => content.exercise(id)).filter(fresh);
  // A slot's targets are seconds or reps, as its choices are; a fallback stays the same kind.
  const timed = content.exercise(slot.choices[0])?.loadType === 'duration';
  const movement = content
    .byPattern(slot.pattern)
    .filter((e) => fresh(e) && (e.loadType === 'duration') === timed);
  const best = (e: Exercise) => fits(e, profile) && avoids(e, profile) && suits(e, profile);
  const safe = (e: Exercise) => fits(e, profile) && avoids(e, profile);
  const any = (e: Exercise) => fits(e, profile);
  return (
    choices.find(best) ??
    choices.find(safe) ??
    movement.find(best) ??
    movement.find(safe) ??
    choices.find(any) ??
    movement.find(any)
  );
}

/** Targets for an exercise the person adds: the config's, teen-sized when young, seconds when timed. */
export function targetFor(exercise: Exercise, profile: Profile, content: Content): Omit<PlanExercise, 'exerciseId'> {
  const { added, teen, defaultRestSeconds } = content.config;
  const young = profile.age !== 'adult';
  const timed = exercise.loadType === 'duration';
  const [repsMin, repsMax] = timed ? added.seconds : young ? teen.reps : added.reps;
  return { sets: young ? teen.sets : added.sets, repsMin, repsMax, restSeconds: defaultRestSeconds };
}

/**
 * Targets after swapping `from` for `to`: kept, unless the swap goes between timed and counted,
 * when the reps (or seconds) start again from `targetFor`. Sets and rest stay.
 */
export function swapTarget(from: PlanExercise, to: Exercise, profile: Profile, content: Content): Omit<PlanExercise, 'exerciseId'> {
  const wasTimed = content.exercise(from.exerciseId)?.loadType === 'duration';
  const { exerciseId: _id, ...kept } = from;
  if (wasTimed === (to.loadType === 'duration')) return kept;
  const { repsMin, repsMax } = targetFor(to, profile, content);
  return { ...kept, repsMin, repsMax };
}

type Entry = PlanExercise & { priority: number };

/** Trims sets, then drops the least important exercises, until the workout fits the minutes. */
function fitTime(entries: Entry[], minutes: number, content: Content): Entry[] {
  const { setMinutes, warmupMinutes } = content.config;
  const over = (list: Entry[]) => list.reduce((sum, e) => sum + e.sets, 0) * setMinutes + warmupMinutes > minutes;
  let list = entries.map((e) => ({ ...e }));
  const byPriority = () => [...list].sort((a, b) => b.priority - a.priority);
  while (over(list) && list.length > 1) {
    const trimmable = byPriority().find((e) => e.sets > 2);
    if (trimmable) trimmable.sets = 2;
    else list = list.filter((e) => e !== byPriority()[0]);
  }
  return list;
}

/** Fills a plan's slots once, for this person's kit, limits, level, age and time. */
export function buildPlan(program: Program, profile: Profile, content: Content, reasons: Reason[] = []): BuiltPlan {
  const young = profile.age !== 'adult';
  const workouts = program.days.map((day) => {
    const entries: Entry[] = [];
    const used = new Set<string>();
    for (const slot of day.slots) {
      const exercise = fillSlot(slot, profile, content, used);
      if (!exercise) continue;
      used.add(exercise.id);
      const timed = exercise.loadType === 'duration';
      entries.push({
        exerciseId: exercise.id,
        sets: young ? content.config.teen.sets : slot.sets,
        repsMin: young && !timed ? content.config.teen.reps[0] : slot.reps[0],
        repsMax: young && !timed ? content.config.teen.reps[1] : slot.reps[1],
        restSeconds: slot.restSeconds,
        priority: slot.priority,
      });
    }
    const kept = fitTime(entries, profile.minutes, content);
    return {
      name: day.name,
      short: day.short,
      exercises: kept.map(({ priority: _priority, ...exercise }) => exercise),
    };
  });
  return { programId: program.id, name: program.name, contentVersion: content.version, reasons, workouts };
}
