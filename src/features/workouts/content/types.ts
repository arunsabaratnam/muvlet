/*
 * The shape of the workout content: the exercise catalogue, the plans, and the tuning numbers.
 * The content itself is data (exercises.json, programs.json, config.json); these types are its
 * contract with the code.
 */

export const PATTERNS = [
  'squat',
  'hinge',
  'lunge',
  'push-horizontal',
  'push-vertical',
  'pull-horizontal',
  'pull-vertical',
  'core',
  'arms',
  'calves',
  'shoulders-isolation',
  'glutes',
  'other',
] as const;
export type Pattern = (typeof PATTERNS)[number];

export const EQUIPMENT = [
  'dumbbells',
  'barbell',
  'bench',
  'incline-bench',
  'rack',
  'machine',
  'cable',
  'pullup-bar',
  'bands',
  'kettlebell',
  'bodyweight',
  'other',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const LOAD_TYPES = ['weight-reps', 'bodyweight-reps', 'duration'] as const;
export type LoadType = (typeof LOAD_TYPES)[number];

/** The body areas the library filters by. */
export const AREAS = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'] as const;
export type Area = (typeof AREAS)[number];

export const PLACES = ['gym', 'home-dumbbells', 'home-none'] as const;
export type Place = (typeof PLACES)[number];

export type Level = 1 | 2 | 3;

export type Exercise = {
  /** Permanent kebab-case slug, one per implement. Never reused. */
  id: string;
  name: string;
  /** Other names people search for, e.g. "DB press". */
  aliases: string[];
  pattern: Pattern;
  primary: Area[];
  secondary: Area[];
  /** Everything it needs. Exercises that need nothing list only `bodyweight`. */
  equipment: Equipment[];
  /** Decides the logger's columns. */
  loadType: LoadType;
  level: Level;
  unilateral: boolean;
  easier?: string;
  harder?: string;
  /** Onboarding body areas this loads, e.g. "Knees". */
  avoidFor: string[];
  steps: string[];
  feel: string;
  /** An Everkinetic drawing id, e.g. "0055", or null when no drawing matches exactly. */
  drawing: string | null;
  /**
   * Everkinetic draws the relaxed position first. True when the move starts in the working
   * position instead (presses and squats start with arms straight or standing tall).
   */
  startsAtTension: boolean;
  /** Form check covers it (its id is one of Form check's moves). */
  formCheck: boolean;
};

export type Slot = {
  id: string;
  pattern: Pattern;
  /** Exercise ids, best first. */
  choices: string[];
  sets: number;
  reps: [number, number];
  restSeconds: number;
  /** Lower is kept longer when time is short. */
  priority: number;
};

export type ProgramDay = {
  id: string;
  name: string;
  /** A short label for the week strip, e.g. "A" or "Push". */
  short: string;
  slots: Slot[];
};

export type Program = {
  id: string;
  name: string;
  summary: string;
  fit: { days: number[]; place: Place; level: Level };
  days: ProgramDay[];
};

export type Config = {
  /** Minutes one set takes, rest included. */
  setMinutes: number;
  warmupMinutes: number;
  defaultRestSeconds: number;
  /** Sets per exercise in a member's first workout ever. */
  firstSessionMaxSets: number;
  /** Targets for an exercise the person adds themselves: reps, or seconds for a timed one. */
  added: { sets: number; reps: [number, number]; seconds: [number, number] };
  /** The prescription for under-18s and unknown ages. */
  teen: { sets: number; reps: [number, number] };
  /** The workout's time of day for each onboarding answer, "HH:MM". */
  workoutTime: Record<'Morning' | 'Lunch' | 'Evening', string>;
  /** The logger's − and + step. */
  weightStep: { kg: number; lb: number };
  /** Onboarding's kit names, mapped to equipment. */
  kit: Record<string, Equipment[]>;
};

export type Content = {
  version: number;
  exercises: Exercise[];
  programs: Program[];
  config: Config;
  /** Old exercise id → its replacement. */
  redirects: Record<string, string>;
  /** An exercise by id, following redirects. */
  exercise(id: string): Exercise | undefined;
  byPattern(pattern: Pattern): Exercise[];
  program(id: string): Program | undefined;
};
