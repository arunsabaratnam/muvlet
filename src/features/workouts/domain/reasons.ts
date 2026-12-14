import type { Program } from '../content/types';

export type ReasonCode =
  | 'days'
  | 'kit-gym'
  | 'kit-dumbbells'
  | 'kit-bodyweight'
  | 'limit'
  | 'new-to-lifting'
  | 'confidence';

/** Why a plan was picked, from one of the person's answers. */
export type Reason = { code: ReasonCode; days?: number; area?: string };

const FULL_BODY = new Set(['full-body-starter', 'machine-starter', 'full-body-home', 'bodyweight-basics']);
const UPPER_LOWER = new Set(['upper-lower', 'upper-lower-home']);

function daysText(days: number, program: Program) {
  const workouts = program.days.length;
  if (FULL_BODY.has(program.id) && days <= 3) return `Every muscle twice a week on your ${days} days`;
  if (UPPER_LOWER.has(program.id) && days === 4) return 'Upper and lower body, each twice a week on your 4 days';
  if (workouts === days) return `A workout for each of your ${days} days`;
  return `${workouts} workouts that take turns over your ${days} days`;
}

/** A reason as a short line on onboarding's plan step. Copy lives here, keyed by code. */
export function reasonText(reason: Reason, program: Program): string {
  switch (reason.code) {
    case 'days':
      return daysText(reason.days ?? program.fit.days[0], program);
    case 'limit':
      return `Easy on your ${(reason.area ?? 'body').toLowerCase()}`;
    case 'confidence':
      return 'Machines guide each move while you learn';
    case 'new-to-lifting':
      return 'Simple moves to learn first';
    case 'kit-gym':
      return 'Uses the gym’s dumbbells, cables and machines';
    case 'kit-dumbbells':
      return 'Built for your dumbbells at home';
    case 'kit-bodyweight':
      return 'No weights needed';
  }
}
