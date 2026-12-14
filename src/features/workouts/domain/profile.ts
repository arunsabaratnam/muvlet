import {
  DEFAULT_ANSWERS,
  type Answers,
  type Experience,
  type Goal,
  type TimeOfDay,
} from '@/features/onboarding/answers';

import { EQUIPMENT, type Content, type Equipment, type Place } from '../content/types';
import { toMondayFirst } from './weekdays';

export type AgeGroup = 'adult' | 'teen' | 'unknown';

/** What the workout rules need from the onboarding answers. */
export type Profile = {
  /** Training days, Monday-first, in order. */
  days: number[];
  kit: Set<Equipment>;
  place: Place;
  experience: Experience | null;
  goal: Goal | null;
  minutes: number;
  /** Body areas to go easy on; never "Nothing". */
  limits: string[];
  /** Unknown when About you was skipped or not answered: it may be someone under 18. */
  age: AgeGroup;
  units: 'lb' | 'kg';
  time: TimeOfDay;
};

/** A gym has everything the catalogue can ask for. */
const GYM: Equipment[] = EQUIPMENT.filter((item) => item !== 'other');

/** The kit onboarding's names stand for, through the content's map; unknown names are skipped. */
function homeKit(names: string[], content: Content): Equipment[] {
  return names.flatMap((name) => content.config.kit[name] ?? []);
}

export function profileOf(answers: Answers | null, content: Content): Profile {
  const a = answers ?? DEFAULT_ANSWERS;
  const home = homeKit(a.equipment, content);

  let place: Place;
  let kit: Equipment[];
  if (a.place === 'Home') {
    place = home.includes('dumbbells') ? 'home-dumbbells' : 'home-none';
    kit = home;
  } else {
    // A gym, both, or not answered yet: the gym has the lot.
    place = 'gym';
    kit = [...GYM, ...home];
  }

  const answeredAbout = a.aboutDone && !a.skippedAbout;
  return {
    days: [...a.days].map(toMondayFirst).sort((x, y) => x - y),
    kit: new Set<Equipment>([...kit, 'bodyweight']),
    place,
    experience: a.experience,
    goal: a.goal,
    minutes: a.minutes,
    limits: a.limits.filter((limit) => limit !== 'Nothing'),
    age: !answeredAbout ? 'unknown' : a.age < 18 ? 'teen' : 'adult',
    units: a.weightUnits,
    time: a.time,
  };
}
