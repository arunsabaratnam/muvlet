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
 * The exercise for a slot. The slot's own choices come first, then any exercise with the same
 * movement; at each step the safest fit wins: kit and limits and level, then kit and limits,
 * then kit alone (shown with a "go easy" tag). Undefined when nothing fits the kit.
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
  const tests: ((e: Exercise) => boolean)[] = [
    (e) => fits(e, profile) && avoids(e, profile) && suits(e, profile),
    (e) => fits(e, profile) && avoids(e, profile),
    (e) => fits(e, profile),
  ];
  for (const test of tests) {
    const found = choices.find(test) ?? movement.find(test);
    if (found) return found;
  }
  return undefined;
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
