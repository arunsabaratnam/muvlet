import type { Area, Content, Equipment, Place, Program } from '../content/types';
import type { Profile } from './profile';
import { fits } from './tags';

export type FitFacts = {
  days: number[];
  /** The shortest and longest workout, in minutes, at the plan's own sets. */
  minutes: [number, number];
  place: Place;
  /** Kit some slot needs that the person doesn't have. */
  needs: Equipment[];
  /** On the person's days, the main muscles get about one workout a week. */
  oncePerWeek: boolean;
};

const MAIN: Area[] = ['chest', 'back', 'legs'];
const toFive = (n: number) => Math.round(n / 5) * 5;

/** Facts about how any plan fits the person, for the plan list and a plan's page. Never prose. */
export function fitFacts(program: Program, profile: Profile, content: Content): FitFacts {
  const { setMinutes, warmupMinutes } = content.config;
  const lengths = program.days.map((day) =>
    toFive(day.slots.reduce((sum, slot) => sum + slot.sets, 0) * setMinutes + warmupMinutes),
  );

  const needs = new Set<Equipment>();
  for (const slot of program.days.flatMap((day) => day.slots)) {
    const choices = slot.choices.map((id) => content.exercise(id)!);
    if (choices.some((e) => fits(e, profile))) continue;
    for (const item of choices[0].equipment) if (!profile.kit.has(item)) needs.add(item);
  }

  // How often each main muscle comes round in a week of the person's days.
  const days = Math.max(1, profile.days.length);
  const perWeek = MAIN.map((area) => {
    const workouts = program.days.filter((day) =>
      day.slots.some((slot) => content.exercise(slot.choices[0])!.primary.includes(area)),
    ).length;
    return (workouts * days) / program.days.length;
  });

  return {
    days: program.fit.days,
    minutes: [Math.min(...lengths), Math.max(...lengths)],
    place: program.fit.place,
    needs: [...needs],
    oncePerWeek: perWeek.some((times) => times > 0 && times < 1.5),
  };
}
