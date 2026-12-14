import { content } from '@/features/workouts/content';
import { buildPlan } from '@/features/workouts/domain/build-plan';
import { profileOf } from '@/features/workouts/domain/profile';
import { reasonText } from '@/features/workouts/domain/reasons';
import { recommend } from '@/features/workouts/domain/recommend';

import type { Answers } from './answers';
import { foodTargets, planWeek } from './plan';

/**
 * The plan the answers pick, built for them, with the two reasons why and what the plan card
 * shows. The same answers always give the same plan.
 */
export function pickedPlan(answers: Answers) {
  const profile = profileOf(answers, content);
  const { program, reasons } = recommend(profile, content);
  const built = buildPlan(program, profile, content, reasons);
  return {
    built,
    why: reasons.map((reason) => reasonText(reason, program)),
    card: {
      title: built.name,
      week: planWeek(answers.days, built.workouts.map((w) => w.short)),
      minutes: answers.minutes,
      ...foodTargets(answers),
    },
  };
}
