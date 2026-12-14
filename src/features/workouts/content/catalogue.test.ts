import { content } from './index';
import type { Equipment, Place } from './types';

const FORM_CHECK_IDS = [
  'bicep-curl',
  'bodyweight-squat',
  'forearm-plank',
  'dumbbell-bench-press',
  'seated-shoulder-press',
  'incline-push-up',
  'lateral-raise',
  'triceps-rope-pushdown',
];

/** The least kit a place can count on. */
const PLACE_KIT: Record<Place, Equipment[] | 'all'> = {
  gym: 'all',
  'home-dumbbells': ['dumbbells', 'bench', 'bodyweight'],
  'home-none': ['bodyweight'],
};

test('parses the shipped content', () => {
  expect(content.exercises.length).toBeGreaterThanOrEqual(50);
  expect(content.exercises.length).toBeLessThanOrEqual(70);
  expect(content.programs).toHaveLength(8);
});

test('includes every Form check id, marked as covered by Form check', () => {
  for (const id of FORM_CHECK_IDS) {
    expect(content.exercise(id)?.formCheck).toBe(true);
  }
});

test('gives every slot at least one choice for each place it is meant for', () => {
  for (const program of content.programs) {
    const kit = PLACE_KIT[program.fit.place];
    for (const day of program.days) {
      for (const slot of day.slots) {
        const usable = slot.choices.some((id) => {
          const needs = content.exercise(id)!.equipment;
          return kit === 'all' || needs.every((item) => kit.includes(item));
        });
        expect({ slot: `${program.id}.${day.id}.${slot.id}`, usable }).toEqual({
          slot: `${program.id}.${day.id}.${slot.id}`,
          usable: true,
        });
      }
    }
  }
});

test('uses the verified drawing ids', () => {
  const verified: Record<string, string> = {
    'dumbbell-bench-press': '0055',
    'dumbbell-box-squat': '0136',
    'seated-cable-row': '0025',
    'dumbbell-deadlift': '0107',
    'lateral-raise': '0018',
    'dumbbell-lunge': '0115',
    'close-grip-pulldown': '0096',
    'incline-dumbbell-press': '0061',
    'glute-bridge': '0109',
    'bicep-curl': '0224',
    'triceps-rope-pushdown': '0206',
    'one-arm-dumbbell-row': '0024',
    'leg-press': '0127',
    'dumbbell-squat': '0130',
  };
  for (const [id, drawing] of Object.entries(verified)) {
    expect(content.exercise(id)?.drawing).toBe(drawing);
  }
});

test('keeps Full Body Starter A and B as specified', () => {
  const plan = content.program('full-body-starter')!;
  const firsts = plan.days.map((day) =>
    day.slots.map((slot) => [slot.pattern, slot.choices[0], slot.sets]),
  );
  expect(firsts).toEqual([
    [
      ['squat', 'dumbbell-box-squat', 3],
      ['push-horizontal', 'dumbbell-bench-press', 3],
      ['pull-horizontal', 'seated-cable-row', 3],
      ['hinge', 'dumbbell-deadlift', 3],
      ['shoulders-isolation', 'lateral-raise', 3],
    ],
    [
      ['lunge', 'dumbbell-lunge', 3],
      ['pull-vertical', 'close-grip-pulldown', 3],
      ['push-horizontal', 'incline-dumbbell-press', 3],
      ['glutes', 'glute-bridge', 3],
      ['arms', 'bicep-curl', 2],
      ['arms', 'triceps-rope-pushdown', 2],
    ],
  ]);
  // B's lunge slot falls back to the leg press for knees.
  expect(plan.days[1].slots[0].choices).toEqual([
    'dumbbell-lunge',
    'dumbbell-reverse-lunge',
    'dumbbell-step-up',
    'leg-press',
  ]);
});

test('includes kettlebell and band moves for home kit without dumbbells', () => {
  for (const id of ['kettlebell-goblet-squat', 'kettlebell-deadlift', 'band-row', 'band-pull-apart']) {
    expect(content.exercise(id)).toBeDefined();
  }
});

test('maps every onboarding kit name to equipment', () => {
  for (const name of ['Dumbbells', 'Bands', 'Kettlebells', 'Bench', 'Pull-up bar', 'Barbell', 'Squat rack', 'Cable machine', 'Machines', 'Cables', 'Just my body']) {
    expect(content.config.kit[name]?.length).toBeGreaterThan(0);
  }
});

test('writes two to four steps and a feel line for every exercise', () => {
  for (const exercise of content.exercises) {
    expect(exercise.steps.length).toBeGreaterThanOrEqual(2);
    expect(exercise.steps.length).toBeLessThanOrEqual(4);
    expect(exercise.feel.length).toBeGreaterThan(0);
  }
});
