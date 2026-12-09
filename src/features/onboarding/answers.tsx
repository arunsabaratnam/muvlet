import { createContext, use, useEffect, useEffectEvent, useState, type ReactNode } from 'react';

/*
 * What the user tells the coaches during onboarding. Kept in memory only for now:
 * it lasts while the flow is open and goes when the app closes (no accounts yet).
 */

export type Goal =
  | 'Get stronger'
  | 'Lose some fat'
  | 'Feel fitter and healthier'
  | 'Feel confident at the gym';
export type Experience = 'Never lifted' | 'Tried it a few times' | 'Used to train, not lately';
export type TimeOfDay = 'Morning' | 'Lunch' | 'Evening';
export type Place = 'Gym' | 'Home' | 'Both';
export type HeightUnits = 'ft' | 'cm';
export type WeightUnits = 'lb' | 'kg';
export type Sex = 'Male' | 'Female';
export type Reminders = 'Gentle' | 'Regular' | 'Off';

export type Answers = {
  goal: Goal | null;
  experience: Experience | null;
  /** Training days, 0 = Sunday. */
  days: number[];
  time: TimeOfDay;
  place: Place | null;
  /** At a gym, GYM_KIT; at home or both, what was ticked on What's at home. */
  equipment: string[];
  minutes: number;
  heightUnits: HeightUnits;
  weightUnits: WeightUnits;
  sex: Sex | null;
  heightCm: number;
  weightKg: number;
  age: number;
  /** True when About you was skipped, so the plan leaves out food targets. */
  skippedAbout: boolean;
  /** True once About you was answered (not just showing its starting values). */
  aboutDone: boolean;
  /** Body areas to go easy on, or just "Nothing". Empty until answered. */
  limits: string[];
  reminders: Reminders;
};

export const KG_PER_LB = 0.4536;

/** What a gym has. The plan takes it as given there, so gym users aren't asked. */
export const GYM_KIT = ['Dumbbells', 'Barbell', 'Bench', 'Machines', 'Cables'];

/** The "none of these" choice on What's at home. */
export const BODY_ONLY = 'Just my body';

// Starting answers, as in the mockup.
export const DEFAULT_ANSWERS: Answers = {
  goal: null,
  experience: null,
  days: [1, 3, 5],
  time: 'Evening',
  place: null,
  equipment: [],
  minutes: 45,
  heightUnits: 'ft',
  weightUnits: 'lb',
  sex: null,
  heightCm: 175,
  weightKg: 170 * KG_PER_LB,
  age: 28,
  skippedAbout: false,
  aboutDone: false,
  limits: [],
  reminders: 'Gentle',
};

/**
 * Ticks or unticks `item` in a multi-pick list. `only` is the "none of these" choice
 * (e.g. "Nothing"): picking it clears the rest, picking anything else clears it, and the
 * list falls back to it when emptied.
 */
export function toggle(list: string[], item: string, only?: string): string[] {
  if (item === only) return [item];
  const rest = list.filter((x) => x !== only);
  const next = rest.includes(item) ? rest.filter((x) => x !== item) : [...rest, item];
  return next.length || !only ? next : [only];
}

/** Height as the user reads it: feet and inches, or centimetres. */
export function formatHeight(cm: number, units: HeightUnits) {
  if (units === 'cm') return `${Math.round(cm)} cm`;
  const inches = Math.round(cm / 2.54);
  return `${Math.floor(inches / 12)}′ ${inches % 12}″`;
}

export function formatWeight(kg: number, units: WeightUnits) {
  return units === 'kg' ? `${Math.round(kg)} kg` : `${Math.round(kg / KG_PER_LB)} lb`;
}

/** The rows on a picker wheel: what each one shows and the stored value it stands for. */
export type WheelOptions = { labels: string[]; values: number[] };

function range(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** Inch by inch (4′ 4″ to 7′ 2″) or centimetre by centimetre. Stored in cm. */
export function heightOptions(units: HeightUnits): WheelOptions {
  const values = units === 'ft' ? range(52, 86).map((inches) => inches * 2.54) : range(130, 220);
  return { values, labels: values.map((cm) => formatHeight(cm, units)) };
}

/** Pound by pound with lb, kilogram by kilogram with kg. Stored in kg. */
export function weightOptions(units: WeightUnits): WheelOptions {
  const values = units === 'lb' ? range(80, 400).map((lb) => lb * KG_PER_LB) : range(36, 181);
  return { values, labels: values.map((kg) => formatWeight(kg, units)) };
}

/** 14 to 90: no under-13s (COPPA), and 14 is Quebec's age of consent for personal data (spec §13). */
export function ageOptions(): WheelOptions {
  const values = range(14, 90);
  return { values, labels: values.map(String) };
}

/** The row whose value is closest to `value`. */
export function nearestRow(values: number[], value: number) {
  return values.reduce(
    (best, v, i) => (Math.abs(v - value) < Math.abs(values[best] - value) ? i : best),
    0,
  );
}

type AnswersContext = {
  answers: Answers;
  update: (changes: Partial<Answers>) => void;
};

const Context = createContext<AnswersContext | null>(null);

type AnswersProviderProps = {
  children: ReactNode;
  /** Answers saved before, so coming back to onboarding doesn't start from scratch. */
  initial?: Answers | null;
  /** Called with the whole set of answers after each change, so they outlast the app closing. */
  onSave?: (answers: Answers) => unknown;
};

export function AnswersProvider({ children, initial, onSave }: AnswersProviderProps) {
  const [answers, setAnswers] = useState(initial ?? DEFAULT_ANSWERS);
  // The starting answers are only defaults, so nothing is saved until someone answers.
  const [answered, setAnswered] = useState(false);
  const update = (changes: Partial<Answers>) => {
    setAnswered(true);
    setAnswers((current) => ({ ...current, ...changes }));
  };
  // Saving is best effort: a failed write mustn't surface as an unhandled error mid-onboarding.
  const save = useEffectEvent((latest: Answers) => {
    Promise.resolve(onSave?.(latest)).catch(() => {});
  });
  useEffect(() => {
    if (answered) save(answers);
  }, [answered, answers]);
  return <Context value={{ answers, update }}>{children}</Context>;
}

export function useAnswers() {
  const context = use(Context);
  if (!context) throw new Error('useAnswers must be used inside AnswersProvider');
  return context;
}
