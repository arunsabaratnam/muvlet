import { DEFAULT_ANSWERS, type Answers } from '@/features/onboarding/answers';

import { content } from '../content';
import { parseContent } from '../content/content';
import { buildPlan, swapTarget, targetFor } from './build-plan';
import { fitFacts } from './fit';
import { profileOf } from './profile';
import { swapOptions } from './swaps';
import { tagsFor } from './tags';

const gym = (change: Partial<Answers> = {}) =>
  profileOf({ ...DEFAULT_ANSWERS, place: 'Gym', equipment: ['Dumbbells'], experience: 'Tried it a few times', aboutDone: true, age: 30, ...change }, content);
const starter = content.program('full-body-starter')!;
const sets = (workout: { exercises: { sets: number }[] }) => workout.exercises.reduce((sum, e) => sum + e.sets, 0);

test('Full Body Starter at 45 minutes keeps every exercise: 15 sets and 16', () => {
  const plan = buildPlan(starter, gym(), content);
  expect(plan.workouts.map((w) => w.name)).toEqual(['Full body A', 'Full body B']);
  expect(plan.workouts.map(sets)).toEqual([15, 16]);
  expect(plan.workouts[0].exercises[0]).toEqual({
    exerciseId: 'dumbbell-box-squat',
    sets: 3,
    repsMin: 8,
    repsMax: 12,
    restSeconds: 120,
  });
});

test('knees: the lunge slot falls through to the leg press', () => {
  const plan = buildPlan(starter, gym({ limits: ['Knees'] }), content);
  expect(plan.workouts[1].exercises[0].exerciseId).toBe('leg-press');
});

test('a lower back limit swaps the deadlift for a leg curl from the same movement group', () => {
  const plan = buildPlan(starter, gym({ limits: ['Lower back'] }), content);
  const hinge = plan.workouts[0].exercises[3].exerciseId;
  expect(content.exercise(hinge)!.avoidFor).not.toContain('Lower back');
});

test('20 minutes keeps the time budget by trimming sets, then dropping the lowest priority', () => {
  const plan = buildPlan(starter, gym({ minutes: 20 }), content);
  for (const workout of plan.workouts) expect(sets(workout) * 2.5 + 5).toBeLessThanOrEqual(20);
  expect(plan.workouts[0].exercises.map((e) => e.exerciseId)).toEqual([
    'dumbbell-box-squat',
    'dumbbell-bench-press',
    'seated-cable-row',
  ]);
});

test('teens and unknown ages get 2 sets of 10–15', () => {
  for (const change of [{ age: 16 }, { aboutDone: false }]) {
    const plan = buildPlan(starter, gym(change), content);
    for (const e of plan.workouts.flatMap((w) => w.exercises)) {
      expect(e.sets).toBe(2);
      expect([e.repsMin, e.repsMax]).toEqual([10, 15]);
    }
  }
});

test('home with nothing: Bodyweight Basics needs no kit', () => {
  const profile = profileOf({ ...DEFAULT_ANSWERS, place: 'Home', equipment: ['Just my body'] }, content);
  const plan = buildPlan(content.program('bodyweight-basics')!, profile, content);
  for (const e of plan.workouts.flatMap((w) => w.exercises)) {
    expect(content.exercise(e.exerciseId)!.equipment).toEqual(['bodyweight']);
  }
});

test('a beginner gets level-1 moves where the movement has one', () => {
  const plan = buildPlan(starter, gym({ experience: 'Never lifted' }), content);
  for (const e of plan.workouts.flatMap((w) => w.exercises)) {
    expect(content.exercise(e.exerciseId)!.level).toBe(1);
  }
});

test('keeps the plan name, reasons and content version', () => {
  const plan = buildPlan(starter, gym(), content, [{ code: 'days', days: 3 }]);
  expect(plan).toMatchObject({ programId: 'full-body-starter', name: 'Full Body Starter', contentVersion: content.version });
  expect(plan.reasons).toEqual([{ code: 'days', days: 3 }]);
});

test('fit facts: Push, Pull, Legs on 3 days trains each muscle once a week', () => {
  expect(fitFacts(content.program('push-pull-legs')!, gym(), content).oncePerWeek).toBe(true);
  expect(fitFacts(starter, gym(), content).oncePerWeek).toBe(false);
});

test('fit facts: a gym plan names the kit a dumbbell home lacks', () => {
  const home = profileOf({ ...DEFAULT_ANSWERS, place: 'Home', equipment: ['Dumbbells', 'Bench'] }, content);
  const needs = fitFacts(content.program('five-day-builder')!, home, content).needs;
  expect(needs.length).toBeGreaterThan(0);
  expect(needs.some((item) => item === 'barbell' || item === 'machine' || item === 'cable')).toBe(true);
  expect(fitFacts(content.program('bodyweight-basics')!, home, content).needs).toEqual([]);
});

test('fit facts: minutes as a range across the workouts', () => {
  expect(fitFacts(starter, gym(), content).minutes).toEqual([45, 45]);
});

test('swaps: same movement and safe first, then the same muscles', () => {
  const options = swapOptions('dumbbell-box-squat', gym({ limits: ['Knees'] }), content);
  const best = options.best.map((e) => e.id);
  expect(best).toContain('leg-press');
  expect(best).not.toContain('dumbbell-lunge');
  expect(best).not.toContain('dumbbell-box-squat');
  expect(options.more.map((e) => e.id)).toContain('dumbbell-lunge');
});

test('tags: go easy for a limit, new move for a beginner, in plan for the plan', () => {
  const lunge = content.exercise('dumbbell-lunge')!;
  expect(tagsFor(lunge, gym({ limits: ['Knees'] }))).toEqual(['go-easy']);
  expect(tagsFor(content.exercise('push-up')!, gym({ experience: 'Never lifted' }))).toEqual(['new-move']);
  expect(tagsFor(lunge, gym(), new Set(['dumbbell-lunge']))).toEqual(['in-plan']);
});

test('never puts the same exercise twice in one workout', () => {
  for (const program of content.programs) {
    for (const limits of [[], ['Knees'], ['Lower back'], ['Shoulders']]) {
      const plan = buildPlan(program, gym({ limits }), content);
      for (const workout of plan.workouts) {
        const ids = workout.exercises.map((e) => e.exerciseId);
        expect(new Set(ids).size).toBe(ids.length);
      }
    }
  }
});

test('a fallback keeps the slot timed or counted, as its choices are', () => {
  const base = { aliases: [], primary: ['core'], secondary: [], unilateral: false, avoidFor: [], steps: ['One.', 'Two.'], feel: 'Core.', drawing: null, formCheck: false, level: 1, pattern: 'core' };
  const small = parseContent({
    version: 1,
    config: { ...content.config },
    redirects: {},
    exercises: [
      { ...base, id: 'cable-crunch', name: 'Cable crunch', equipment: ['cable'], loadType: 'weight-reps' },
      { ...base, id: 'plank', name: 'Plank', equipment: ['bodyweight'], loadType: 'duration' },
      { ...base, id: 'crunch', name: 'Crunch', equipment: ['bodyweight'], loadType: 'bodyweight-reps' },
    ],
    programs: [{
      id: 'p', name: 'P', summary: 'S.', fit: { days: [3], place: 'gym', level: 1 },
      days: [{ id: 'a', name: 'A', short: 'A', slots: [{ id: 'core', pattern: 'core', choices: ['cable-crunch'], sets: 3, reps: [10, 15], restSeconds: 60, priority: 1 }] }],
    }],
  });
  const home = profileOf({ ...DEFAULT_ANSWERS, place: 'Home', equipment: ['Just my body'], aboutDone: true, age: 30 }, small);
  expect(buildPlan(small.program('p')!, home, small).workouts[0].exercises[0].exerciseId).toBe('crunch');
});

test('a listed level-2 choice beats a level-1 move from outside the slot, tagged New move', () => {
  const home = profileOf(
    { ...DEFAULT_ANSWERS, place: 'Home', equipment: ['Dumbbells'], days: [1, 2, 4, 5], experience: 'Never lifted', aboutDone: true, age: 30 },
    content,
  );
  const plan = buildPlan(content.program('upper-lower-home')!, home, content);
  const rows = plan.workouts.flatMap((w) => w.exercises.map((e) => e.exerciseId)).filter((id) => content.exercise(id)!.pattern === 'pull-horizontal');
  expect(rows).toEqual(['bent-over-dumbbell-row', 'bent-over-dumbbell-row']);
});

test('an exercise the person adds gets the config’s targets, teen-sized when young', () => {
  const adult = gym({ aboutDone: true, age: 30 });
  const teen = gym({ aboutDone: true, age: 16 });
  const { added, teen: young, defaultRestSeconds } = content.config;
  expect(targetFor(content.exercise('lateral-raise')!, adult, content)).toEqual({
    sets: added.sets,
    repsMin: added.reps[0],
    repsMax: added.reps[1],
    restSeconds: defaultRestSeconds,
  });
  expect(targetFor(content.exercise('lateral-raise')!, teen, content)).toMatchObject({ sets: young.sets, repsMin: young.reps[0], repsMax: young.reps[1] });
  expect(targetFor(content.exercise('forearm-plank')!, teen, content)).toMatchObject({ repsMin: added.seconds[0], repsMax: added.seconds[1] });
});

test('a swap keeps the targets unless it changes between timed and counted', () => {
  const adult = gym({ aboutDone: true, age: 30 });
  const row = { exerciseId: 'leg-press', sets: 4, repsMin: 10, repsMax: 12, restSeconds: 120 };
  expect(swapTarget(row, content.exercise('dumbbell-squat')!, adult, content)).toEqual({ sets: 4, repsMin: 10, repsMax: 12, restSeconds: 120 });
  const plank = { exerciseId: 'forearm-plank', sets: 3, repsMin: 20, repsMax: 45, restSeconds: 60 };
  expect(swapTarget(plank, content.exercise('dead-bug')!, adult, content)).toEqual({
    sets: 3,
    repsMin: content.config.added.reps[0],
    repsMax: content.config.added.reps[1],
    restSeconds: 60,
  });
});
