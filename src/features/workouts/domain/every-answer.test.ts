import { BODY_ONLY, DEFAULT_ANSWERS, type Answers, type Experience, type Goal } from '@/features/onboarding/answers';
import { BODY_AREAS } from '@/features/onboarding/body-areas';

import { content } from '../content';
import type { Area } from '../content/types';
import { buildPlan, fillSlot } from './build-plan';
import { profileOf } from './profile';
import { recommend } from './recommend';
import { avoids, fits, tagsFor } from './tags';

const GOALS: Goal[] = ['Get stronger', 'Lose some fat', 'Feel fitter and healthier', 'Feel confident at the gym'];
const EXPERIENCE: Experience[] = ['Never lifted', 'Tried it a few times', 'Used to train, not lately'];
const DAYS = [[1, 3], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 4, 5]];
const PLACES: Pick<Answers, 'place' | 'equipment'>[] = [
  { place: 'Gym', equipment: [] },
  { place: 'Home', equipment: ['Dumbbells', 'Bench'] },
  { place: 'Home', equipment: [BODY_ONLY] },
  { place: 'Home', equipment: ['Kettlebells', 'Bands'] },
  { place: 'Both', equipment: ['Dumbbells'] },
];
const MINUTES = [20, 30, 45, 60];
const LIMITS = [[], ...BODY_AREAS.map((area) => [area]), ['Knees', 'Lower back']];
const AGES: Partial<Answers>[] = [{ aboutDone: true, age: 30 }, { aboutDone: true, age: 16 }, { skippedAbout: true }];
const FULL_BODY = new Set(['full-body-starter', 'machine-starter', 'full-body-home', 'bodyweight-basics']);
const MAIN: Area[] = ['chest', 'back', 'legs'];

test('every onboarding answer gives a sound plan', () => {
  let cases = 0;
  const problems: string[] = [];
  const fail = (what: string, answers: Partial<Answers>) => {
    if (problems.length < 10) problems.push(`${what} :: ${JSON.stringify(answers)}`);
  };

  for (const goal of GOALS)
    for (const experience of EXPERIENCE)
      for (const days of DAYS)
        for (const kit of PLACES)
          for (const minutes of MINUTES)
            for (const limits of LIMITS)
              for (const age of AGES) {
                cases++;
                const change = { goal, experience, days, ...kit, minutes, limits, ...age };
                const profile = profileOf({ ...DEFAULT_ANSWERS, ...change }, content);
                const { program } = recommend(profile, content);
                const plan = buildPlan(program, profile, content);

                for (const workout of plan.workouts) {
                  const sets = workout.exercises.reduce((sum, e) => sum + e.sets, 0);
                  if (sets * content.config.setMinutes + content.config.warmupMinutes > minutes) fail(`over time: ${workout.name}`, change);
                  if (workout.exercises.length < 3) fail(`fewer than 3 exercises: ${workout.name}`, change);
                  for (const e of workout.exercises) {
                    const exercise = content.exercise(e.exerciseId)!;
                    if (!fits(exercise, profile)) fail(`needs kit: ${e.exerciseId}`, change);
                    if (profile.age !== 'adult' && e.sets > 2) fail(`teen sets: ${e.exerciseId}`, change);
                  }
                  if (FULL_BODY.has(program.id)) {
                    const areas = new Set(workout.exercises.flatMap((e) => content.exercise(e.exerciseId)!.primary));
                    for (const area of MAIN) if (!areas.has(area)) fail(`${workout.name} misses ${area}`, change);
                  }
                }

                // Replay each workout's fill as buildPlan does, with what's already in it, so every
                // check is about the exercises the plan really holds.
                for (const [day, workout] of program.days.map((d, i) => [d, plan.workouts[i]] as const)) {
                  const used = new Set<string>();
                  const picks: string[] = [];
                  for (const slot of day.slots) {
                    const pick = fillSlot(slot, profile, content, used);
                    if (!pick) continue;
                    used.add(pick.id);
                    picks.push(pick.id);
                    // A "go easy" pick only when nothing in the slot's movement fits and avoids the conflict.
                    if (!tagsFor(pick, profile).includes('go-easy')) continue;
                    const timed = content.exercise(slot.choices[0])!.loadType === 'duration';
                    const safe = content
                      .byPattern(slot.pattern)
                      .find((e) => !used.has(e.id) && fits(e, profile) && avoids(e, profile) && (e.loadType === 'duration') === timed);
                    if (safe) fail(`${slot.id} took ${pick.id} over safe ${safe.id}`, change);
                  }
                  const ids = workout.exercises.map((e) => e.exerciseId);
                  if (new Set(ids).size !== ids.length) fail(`repeats in ${workout.name}`, change);
                  if (ids.some((id) => !picks.includes(id))) fail(`${workout.name} holds an exercise its slots didn't pick`, change);
                  // An exercise is dropped only when one more at 2 sets wouldn't fit the minutes.
                  const sets = workout.exercises.reduce((sum, e) => sum + e.sets, 0);
                  if (ids.length < picks.length && (sets + 2) * content.config.setMinutes + content.config.warmupMinutes <= minutes) {
                    fail(`${workout.name} dropped an exercise that fits the time`, change);
                  }
                  if (kit.equipment.includes('Kettlebells') && picks.length < day.slots.length) fail(`unfilled slot in ${workout.name}`, change);
                  if (kit.equipment.includes('Kettlebells') && ids.some((id) => content.exercise(id)!.equipment.includes('dumbbells'))) {
                    fail(`${workout.name} needs dumbbells`, change);
                  }
                }
              }

  expect(problems).toEqual([]);
  expect(cases).toBe(4 * 3 * 4 * 5 * 4 * 10 * 3);
});
