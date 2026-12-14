import type { Content, Program } from '../content/types';
import { buildPlan } from './build-plan';
import type { Profile } from './profile';
import type { Reason } from './reasons';

/**
 * The plan that fits the answers best (spec §3's table). Kit and place come first, because they
 * limit what can be done at all; days then pick the family. The same answers always give the same
 * plan.
 */
function programId(profile: Profile): string {
  const days = profile.days.length;
  const beginner = profile.experience === 'Never lifted';
  if (profile.place === 'home-none') return 'bodyweight-basics';
  if (profile.place === 'home-dumbbells') return days <= 3 ? 'full-body-home' : 'upper-lower-home';
  if (days <= 3) {
    return beginner && profile.goal === 'Feel confident at the gym' ? 'machine-starter' : 'full-body-starter';
  }
  if (days === 4 || beginner) return 'upper-lower';
  return 'five-day-builder';
}

/**
 * The second reason: a limit first, then why this kind of plan, then the kit. A limit is named
 * only if the plan as built for them has nothing that loads it, so the line is never false.
 */
function secondReason(profile: Profile, program: Program, content: Content): Reason {
  if (profile.limits.length) {
    const ids = buildPlan(program, profile, content).workouts.flatMap((w) => w.exercises.map((e) => e.exerciseId));
    const loads = (area: string) => ids.some((id) => content.exercise(id)?.avoidFor.includes(area));
    const area = profile.limits.find((limit) => !loads(limit));
    if (area) return { code: 'limit', area };
  }
  if (program.id === 'machine-starter') return { code: 'confidence' };
  if (profile.experience === 'Never lifted') return { code: 'new-to-lifting' };
  if (profile.place === 'home-dumbbells') return { code: 'kit-dumbbells' };
  if (profile.place === 'home-none') return { code: 'kit-bodyweight' };
  return { code: 'kit-gym' };
}

export function recommend(profile: Profile, content: Content): { program: Program; reasons: [Reason, Reason] } {
  const program = content.program(programId(profile));
  if (!program) throw new Error(`Workout content has no plan "${programId(profile)}"`);
  return { program, reasons: [{ code: 'days', days: profile.days.length }, secondReason(profile, program, content)] };
}
