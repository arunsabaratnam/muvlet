import {
  AREAS,
  EQUIPMENT,
  LOAD_TYPES,
  PATTERNS,
  PLACES,
  type Area,
  type Config,
  type Content,
  type Equipment,
  type Exercise,
  type Level,
  type Pattern,
  type Program,
  type ProgramDay,
  type Slot,
} from './types';

/** The content doesn't have the shape the app needs; the message names where. */
export class ContentError extends Error {
  constructor(path: string, problem: string) {
    super(`Workout content: ${path} ${problem}`);
    this.name = 'ContentError';
  }
}

type Obj = Record<string, unknown>;

function obj(value: unknown, path: string): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ContentError(path, 'is not an object');
  }
  return value as Obj;
}

function list(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new ContentError(path, 'is not a list');
  return value;
}

function text(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value) throw new ContentError(path, 'is not text');
  return value;
}

function num(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ContentError(path, 'is not a number');
  }
  return value;
}

function texts(value: unknown, path: string): string[] {
  return list(value, path).map((item, i) => text(item, `${path}[${i}]`));
}

function range(value: unknown, path: string): [number, number] {
  const [min, max] = list(value, path).map((item, i) => num(item, `${path}[${i}]`));
  if (min === undefined || max === undefined || min > max) {
    throw new ContentError(path, 'is not a [min, max] range');
  }
  return [min, max];
}

/** A known value, or `fallback` for one this version doesn't know, so old builds survive new content. */
function known<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function level(value: unknown, path: string): Level {
  const n = num(value, path);
  if (n !== 1 && n !== 2 && n !== 3) throw new ContentError(path, 'is not 1, 2 or 3');
  return n;
}

function parseExercise(value: unknown, path: string): Exercise {
  const e = obj(value, path);
  const optional = (key: string) =>
    e[key] === undefined ? undefined : text(e[key], `${path}.${key}`);
  return {
    id: text(e.id, `${path}.id`),
    name: text(e.name, `${path}.name`),
    aliases: texts(e.aliases ?? [], `${path}.aliases`),
    pattern: known(e.pattern, PATTERNS, 'other'),
    primary: list(e.primary, `${path}.primary`).map((a) => known<Area>(a, AREAS, 'core')),
    secondary: list(e.secondary ?? [], `${path}.secondary`).map((a) => known<Area>(a, AREAS, 'core')),
    equipment: list(e.equipment, `${path}.equipment`).map((q) => known<Equipment>(q, EQUIPMENT, 'other')),
    loadType: known(e.loadType, LOAD_TYPES, 'weight-reps'),
    level: level(e.level, `${path}.level`),
    unilateral: e.unilateral === true,
    easier: optional('easier'),
    harder: optional('harder'),
    avoidFor: texts(e.avoidFor ?? [], `${path}.avoidFor`),
    steps: texts(e.steps, `${path}.steps`),
    feel: text(e.feel, `${path}.feel`),
    drawing: e.drawing === null || e.drawing === undefined ? null : text(e.drawing, `${path}.drawing`),
    startsAtTension: e.startsAtTension === true,
    formCheck: e.formCheck === true,
  };
}

function parseSlot(value: unknown, path: string): Slot {
  const s = obj(value, path);
  return {
    id: text(s.id, `${path}.id`),
    pattern: known(s.pattern, PATTERNS, 'other'),
    choices: texts(s.choices, `${path}.choices`),
    sets: num(s.sets, `${path}.sets`),
    reps: range(s.reps, `${path}.reps`),
    restSeconds: num(s.restSeconds, `${path}.restSeconds`),
    priority: num(s.priority, `${path}.priority`),
  };
}

function parseDay(value: unknown, path: string): ProgramDay {
  const d = obj(value, path);
  return {
    id: text(d.id, `${path}.id`),
    name: text(d.name, `${path}.name`),
    short: text(d.short, `${path}.short`),
    slots: list(d.slots, `${path}.slots`).map((s, i) => parseSlot(s, `${path}.slots[${i}]`)),
  };
}

function parseProgram(value: unknown, path: string): Program {
  const p = obj(value, path);
  const fit = obj(p.fit, `${path}.fit`);
  return {
    id: text(p.id, `${path}.id`),
    name: text(p.name, `${path}.name`),
    summary: text(p.summary, `${path}.summary`),
    fit: {
      days: list(fit.days, `${path}.fit.days`).map((n, i) => num(n, `${path}.fit.days[${i}]`)),
      place: known(fit.place, PLACES, 'gym'),
      level: level(fit.level, `${path}.fit.level`),
    },
    days: list(p.days, `${path}.days`).map((d, i) => parseDay(d, `${path}.days[${i}]`)),
  };
}

function parseConfig(value: unknown): Config {
  const c = obj(value, 'config');
  const teen = obj(c.teen, 'config.teen');
  const time = obj(c.workoutTime, 'config.workoutTime');
  const step = obj(c.weightStep, 'config.weightStep');
  const kit = obj(c.kit, 'config.kit');
  const added = obj(c.added, 'config.added');
  return {
    setMinutes: num(c.setMinutes, 'config.setMinutes'),
    warmupMinutes: num(c.warmupMinutes, 'config.warmupMinutes'),
    defaultRestSeconds: num(c.defaultRestSeconds, 'config.defaultRestSeconds'),
    firstSessionMaxSets: num(c.firstSessionMaxSets, 'config.firstSessionMaxSets'),
    added: {
      sets: num(added.sets, 'config.added.sets'),
      reps: range(added.reps, 'config.added.reps'),
      seconds: range(added.seconds, 'config.added.seconds'),
    },
    teen: { sets: num(teen.sets, 'config.teen.sets'), reps: range(teen.reps, 'config.teen.reps') },
    workoutTime: {
      Morning: text(time.Morning, 'config.workoutTime.Morning'),
      Lunch: text(time.Lunch, 'config.workoutTime.Lunch'),
      Evening: text(time.Evening, 'config.workoutTime.Evening'),
    },
    weightStep: { kg: num(step.kg, 'config.weightStep.kg'), lb: num(step.lb, 'config.weightStep.lb') },
    kit: Object.fromEntries(
      Object.entries(kit).map(([name, items]) => [
        name,
        list(items, `config.kit.${name}`).map((q) => known<Equipment>(q, EQUIPMENT, 'other')),
      ]),
    ),
  };
}

/** Checks the content document once and indexes it. Throws `ContentError` naming what's wrong. */
export function parseContent(doc: unknown): Content {
  const d = obj(doc, 'document');
  const exercises = list(d.exercises, 'exercises').map((e, i) => parseExercise(e, `exercises[${i}]`));
  const byId = new Map<string, Exercise>();
  for (const exercise of exercises) {
    if (byId.has(exercise.id)) throw new ContentError(`exercises.${exercise.id}`, 'is a duplicate id');
    byId.set(exercise.id, exercise);
  }

  const redirects = Object.fromEntries(
    Object.entries(obj(d.redirects ?? {}, 'redirects')).map(([from, to]) => [from, text(to, `redirects.${from}`)]),
  );
  const exercise = (id: string) => byId.get(redirects[id] ?? id);

  const programs = list(d.programs, 'programs').map((p, i) => parseProgram(p, `programs[${i}]`));
  for (const program of programs) {
    for (const day of program.days) {
      for (const slot of day.slots) {
        for (const choice of slot.choices) {
          if (!exercise(choice)) {
            throw new ContentError(`${program.id}.${day.id}.${slot.id}`, `names no exercise "${choice}"`);
          }
        }
      }
    }
  }

  const byPattern = new Map<Pattern, Exercise[]>();
  for (const e of exercises) byPattern.set(e.pattern, [...(byPattern.get(e.pattern) ?? []), e]);
  const byProgram = new Map(programs.map((p) => [p.id, p]));

  return {
    version: num(d.version, 'version'),
    exercises,
    programs,
    config: parseConfig(d.config),
    redirects,
    exercise,
    byPattern: (pattern) => byPattern.get(pattern) ?? [],
    program: (id) => byProgram.get(id),
  };
}
