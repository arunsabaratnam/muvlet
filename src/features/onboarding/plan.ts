import type { Answers } from './answers';

/*
 * What onboarding works out from the answers besides the workouts: Food's calorie and protein
 * targets (Mifflin-St Jeor, with an activity factor that grows with training days), and the week
 * the plan card draws.
 */

export type DayKind = 'workout' | 'rest';

/** Food's targets from the answers. Left out when About you was skipped; no calories under 18. */
export function foodTargets(answers: Answers): { calories?: number; protein?: number } {
  if (answers.skippedAbout) return {};
  const kg = answers.weightKg;
  const sexOffset = answers.sex === 'Male' ? 5 : answers.sex === 'Female' ? -161 : -78;
  let calories =
    (10 * kg + 6.25 * answers.heightCm - 5 * answers.age + sexOffset) * (1.35 + answers.days.length * 0.04);
  if (answers.goal === 'Lose some fat') calories -= 400;
  if (answers.goal === 'Get stronger') calories += 150;
  const protein = Math.round((kg * 1.6) / 5) * 5;

  // Teens are still growing: no calorie target (so no deficit), only protein.
  if (answers.age < 18) return { protein };
  return { calories: Math.round(calories / 50) * 50, protein };
}

/**
 * The week, Monday first: the plan's workouts take turns on the chosen days (Sunday-first, as
 * onboarding saves them); other days are blank.
 */
export function planWeek(days: number[], shorts: string[]): { kind: DayKind; label: string }[] {
  const mondayFirst = [...days].map((day) => (day + 6) % 7).sort((a, b) => a - b);
  let next = 0;
  return [0, 1, 2, 3, 4, 5, 6].map((day) =>
    mondayFirst.includes(day) && shorts.length
      ? { kind: 'workout' as const, label: shorts[next++ % shorts.length] }
      : { kind: 'rest' as const, label: '' },
  );
}

/** 2400 → "2,400", without relying on the device's locale. */
export function withCommas(n: number) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
