import { workoutChipColors } from '@/constants/theme';
import { KG_PER_LB } from '@/features/onboarding/answers';
import { content } from '@/features/workouts/content';
import type { LoggedSession } from '@/features/workouts/domain/history';
import { contrastRatio } from '@/test/contrast';

import { historyFrom, KINDS } from './history';
import { prsFrom, workoutsFrom } from './workouts';

const at = (day: number, h = 18) => new Date(2026, 11, day, h).toISOString();
function session(id: string, day: number, sets: [string, number, number][]): LoggedSession {
  return {
    id,
    name: `Workout ${id}`,
    notes: '',
    programId: 'full-body-starter',
    userProgramId: 'plan',
    userWorkoutId: null,
    startedAt: at(day),
    finishedAt: new Date(new Date(at(day)).getTime() + 46 * 60_000).toISOString(),
    sets: sets.map(([exerciseId, pounds, reps], setIndex) => ({
      exerciseId,
      exercisePosition: exerciseId === sets[0][0] ? 0 : 1,
      setIndex,
      kind: 'normal',
      weightKg: pounds * KG_PER_LB,
      enteredUnit: 'lb',
      reps,
      durationSeconds: null,
      doneAt: at(day),
    })),
  };
}

const mon = session('a', 7, [['leg-press', 130, 12], ['close-grip-pulldown', 70, 10]]);
const wed = session('b', 9, [['dumbbell-bench-press', 40, 10], ['lateral-raise', 15, 12]]);
const fri = session('c', 11, [['leg-press', 140, 12], ['glute-bridge', 0, 15]]);

test('each day is coloured by what was trained', () => {
  expect(historyFrom([fri, wed, mon], content)).toEqual([
    { day: '2026-12-07', kind: 'full' },
    { day: '2026-12-09', kind: 'push' },
    { day: '2026-12-11', kind: 'legs' },
  ]);
  expect(KINDS).toEqual(['push', 'pull', 'legs', 'upper', 'full', 'stretch']);
});

test('workouts carry their bests: a heavier leg press is a PR', () => {
  const workouts = workoutsFrom([fri, wed, mon], content, 'lb');
  expect(workouts.map((w) => [w.day, w.kind, w.title, w.minutes, w.exercises])).toEqual([
    ['2026-12-11', 'legs', 'Workout c', 46, 2],
    ['2026-12-09', 'push', 'Workout b', 46, 2],
    ['2026-12-07', 'full', 'Workout a', 46, 2],
  ]);
  expect(workouts[0].pr).toEqual({ exercise: 'Leg press', short: 'Leg press', value: '140 lb × 12' });
  // A first time on a move is no PR.
  expect(workouts[2].pr).toBeUndefined();
  expect(prsFrom(workouts)).toHaveLength(1);
});

test('the new chips stay readable', () => {
  for (const kind of ['upper', 'full'] as const) {
    expect(contrastRatio(workoutChipColors[kind].ink, workoutChipColors[kind].wash)).toBeGreaterThanOrEqual(4.5);
  }
});
