import { workoutChipColors, workoutColors } from '@/constants/theme';
import { KG_PER_LB } from '@/features/onboarding/answers';
import { content } from '@/features/workouts/content';
import type { LoggedSession } from '@/features/workouts/domain/history';
import { colourDistance, contrastRatio } from '@/test/contrast';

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
  expect(workouts[0].pr).toMatchObject({ exercise: 'Leg press', short: 'Leg press', value: '140 lb × 12' });
  // A first time on a move is no PR.
  expect(workouts[2].pr).toBeUndefined();
  expect(prsFrom(workouts)).toHaveLength(1);
});

test('the new chips stay readable', () => {
  for (const kind of ['upper', 'full'] as const) {
    expect(contrastRatio(workoutChipColors[kind].ink, workoutChipColors[kind].wash)).toBeGreaterThanOrEqual(4.5);
  }
});

test('the grid’s colours stay apart for red-green colour blindness too', () => {
  const kinds = ['push', 'pull', 'legs', 'upper', 'full', 'stretch'] as const;
  for (const vision of ['normal', 'deuteranopia', 'protanopia'] as const) {
    for (const a of kinds) {
      for (const b of kinds) {
        if (a < b) expect({ pair: `${a}/${b} ${vision}`, far: colourDistance(workoutColors[a], workoutColors[b], vision) >= 25 }).toEqual({ pair: `${a}/${b} ${vision}`, far: true });
      }
    }
  }
});

test('two workouts on one day, and every best a workout set', () => {
  const morning = session('m', 11, [['leg-press', 150, 12], ['close-grip-pulldown', 90, 10]]);
  morning.startedAt = new Date(2026, 11, 11, 7).toISOString();
  morning.finishedAt = new Date(2026, 11, 11, 7, 45).toISOString();
  const workouts = workoutsFrom([fri, morning, wed, mon], content, 'lb');
  const ids = workouts.map((w) => w.id);
  expect(new Set(ids).size).toBe(ids.length);
  const prs = prsFrom(workouts);
  expect(new Set(prs.map((pr) => pr.id)).size).toBe(prs.length);
  // The morning beat Monday's leg press and pulldown: two bests, both PRs.
  expect(prs.filter((pr) => pr.day === '2026-12-11' && pr.id.startsWith('m')).map((pr) => pr.exercise).sort()).toEqual(['Close-grip pulldown', 'Leg press']);
});

test('a long history is worked out quickly', () => {
  const many = Array.from({ length: 1000 }, (_, i) => {
    const s = session(`s${i}`, 1, Array.from({ length: 18 }, (_, k): [string, number, number] => [k % 2 ? 'leg-press' : 'close-grip-pulldown', 50 + i, 10]));
    s.startedAt = new Date(2020, 0, 1 + i, 18).toISOString();
    s.finishedAt = new Date(2020, 0, 1 + i, 19).toISOString();
    return s;
  });
  const started = Date.now();
  const workouts = workoutsFrom(many, content, 'lb');
  expect(Date.now() - started).toBeLessThan(500);
  expect(workouts).toHaveLength(1000);
});
