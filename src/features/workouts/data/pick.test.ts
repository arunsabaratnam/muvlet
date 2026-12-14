import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';

import { content } from '../content';
import { profileOf } from '../domain/profile';
import { applyPick } from './pick';

const profile = profileOf({ ...DEFAULT_ANSWERS, place: 'Gym', aboutDone: true, age: 30 }, content);
const rows = [
  { exerciseId: 'leg-press', sets: 4, repsMin: 10, repsMax: 12, restSeconds: 120 },
  { exerciseId: 'forearm-plank', sets: 3, repsMin: 20, repsMax: 45, restSeconds: 60 },
];

test('picked exercises join the end with default targets', () => {
  const next = applyPick(rows, { target: { kind: 'workout', workoutId: 'w' }, ids: ['lateral-raise'] }, profile, content);
  expect(next.at(-1)).toEqual({ exerciseId: 'lateral-raise', sets: 3, repsMin: 8, repsMax: 12, restSeconds: content.config.defaultRestSeconds });
  expect(next.slice(0, 2)).toEqual(rows);
});

test('a swap replaces one row, resetting reps only when it goes timed ↔ counted', () => {
  const swapped = applyPick(rows, { target: { kind: 'swap-workout', workoutId: 'w', index: 1 }, ids: ['dead-bug'] }, profile, content);
  expect(swapped[1]).toEqual({ exerciseId: 'dead-bug', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 60 });
  const same = applyPick(rows, { target: { kind: 'swap-workout', workoutId: 'w', index: 0 }, ids: ['dumbbell-squat'] }, profile, content);
  expect(same[0]).toEqual({ ...rows[0], exerciseId: 'dumbbell-squat' });
});

test('unknown ids are skipped', () => {
  expect(applyPick(rows, { target: { kind: 'workout', workoutId: 'w' }, ids: ['nope'] }, profile, content)).toEqual(rows);
});
