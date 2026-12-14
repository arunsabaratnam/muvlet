import { ContentError, parseContent } from './content';

const config = {
  setMinutes: 2.5,
  warmupMinutes: 5,
  defaultRestSeconds: 90,
  firstSessionMaxSets: 2,
  added: { sets: 3, reps: [8, 12], seconds: [20, 45] },
  teen: { sets: 2, reps: [10, 15] },
  workoutTime: { Morning: '07:00', Lunch: '12:30', Evening: '18:00' },
  weightStep: { kg: 2.5, lb: 5 },
  kit: { Dumbbells: ['dumbbells'] },
};

const exercise = (id: string, change: Record<string, unknown> = {}) => ({
  id,
  name: id.toUpperCase(),
  aliases: [],
  pattern: 'squat',
  primary: ['legs'],
  secondary: [],
  equipment: ['bodyweight'],
  loadType: 'bodyweight-reps',
  level: 1,
  unilateral: false,
  avoidFor: [],
  steps: ['Stand tall.'],
  feel: 'Your legs.',
  drawing: null,
  formCheck: false,
  ...change,
});

const program = (choices: string[]) => ({
  id: 'p',
  name: 'P',
  summary: 'A plan.',
  fit: { days: [2, 3], place: 'gym', level: 1 },
  days: [
    {
      id: 'a',
      name: 'Day A',
      short: 'A',
      slots: [{ id: 'legs-1', pattern: 'squat', choices, sets: 3, reps: [8, 12], restSeconds: 120, priority: 1 }],
    },
  ],
});

const doc = (change: Record<string, unknown> = {}) => ({
  version: 1,
  exercises: [exercise('a')],
  programs: [program(['a'])],
  config,
  redirects: {},
  ...change,
});

test('parses a minimal document and indexes exercises by id and pattern', () => {
  const content = parseContent(doc());
  expect(content.exercise('a')?.name).toBe('A');
  expect(content.byPattern('squat')).toHaveLength(1);
  expect(content.program('p')?.days[0].slots[0].reps).toEqual([8, 12]);
});

test('follows redirects', () => {
  const content = parseContent(doc({ redirects: { old: 'a' } }));
  expect(content.exercise('old')?.id).toBe('a');
});

test('maps an unknown pattern or equipment to "other"', () => {
  const content = parseContent(
    doc({ exercises: [exercise('a'), exercise('b', { pattern: 'cartwheel', equipment: ['trampoline'] })] }),
  );
  expect(content.exercise('b')?.pattern).toBe('other');
  expect(content.exercise('b')?.equipment).toEqual(['other']);
});

test('rejects a slot choice that names no exercise', () => {
  expect(() => parseContent(doc({ programs: [program(['missing'])] }))).toThrow(ContentError);
  expect(() => parseContent(doc({ programs: [program(['missing'])] }))).toThrow(/legs-1/);
});

test('rejects duplicate exercise ids', () => {
  expect(() => parseContent(doc({ exercises: [exercise('a'), exercise('a')] }))).toThrow(/duplicate/i);
});

test('rejects a document that is not an object', () => {
  expect(() => parseContent(null)).toThrow(ContentError);
});

test('reads which drawing frame is the start, defaulting to the relaxed one', () => {
  const content = parseContent(
    doc({ exercises: [exercise('a'), exercise('b', { drawing: '0055', startsAtTension: true })] }),
  );
  expect(content.exercise('a')?.startsAtTension).toBe(false);
  expect(content.exercise('b')?.startsAtTension).toBe(true);
});
