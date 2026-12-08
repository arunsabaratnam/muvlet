import {
  COACH_ORDER,
  isReadId,
  LAUNCH,
  READ_IDS,
  readingMinutes,
  READS,
  seriesOf,
  type Read,
} from './reads';

const COACHES = ['rex', 'axel', 'sage', 'luna'];
// Placeholders, day-specific words, weights and "AI" don't belong in fixed reads.
const BANNED = /\[|tonight|your plan|\d+\s?(lb|kg)\b|\bAI\b/i;

/** Every string in a read, however deep. */
function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}

const words = (count: number) => Array.from({ length: count }, () => 'word').join(' ');

function stub(count: number): Read {
  return {
    ...READS['bench-setup'],
    lead: words(count),
    sections: [{ heading: 'A', body: '' }],
    remember: '',
  };
}

test('every read is complete', () => {
  expect(READ_IDS).toHaveLength(16);
  expect(new Set(READ_IDS).size).toBe(16);
  expect([...READ_IDS].sort()).toEqual(Object.keys(READS).sort());

  for (const id of READ_IDS) {
    const read = READS[id];
    expect(read.id).toBe(id);
    expect(COACHES).toContain(read.coach);
    expect(read.sections.length).toBeGreaterThanOrEqual(2);
    expect(read.sections.length).toBeLessThanOrEqual(3);
    expect(read.questions).toHaveLength(3);

    const headings = read.sections.map((section) => section.heading);
    for (const question of read.questions) {
      expect(headings).toContain(question.from);
      if (question.kind === 'stop') expect(question.urgent?.trim()).toBeTruthy();
      else expect(question.urgent).toBeUndefined();
    }

    for (const text of strings(read)) expect(text).not.toMatch(BANNED);
  }
});

test('reading time comes from the words', () => {
  expect(readingMinutes(stub(150))).toBe(1);
  expect(readingMinutes(stub(201))).toBe(2);
  expect(readingMinutes(stub(0))).toBe(1);
  for (const id of READ_IDS) expect([1, 2]).toContain(readingMinutes(READS[id]));
});

test('no read claims something was made for the person', () => {
  for (const id of READ_IDS) {
    for (const text of strings(READS[id])) {
      expect(text).not.toMatch(/worked out for you|set for you|made for you|your goal/i);
    }
  }
});

test('a stop says when to get help today, and when to call emergency services', () => {
  const stops = READ_IDS.flatMap((id) => READS[id].questions).filter((q) => q.kind === 'stop');
  for (const stop of stops) {
    expect(stop.urgent).toMatch(/today/i);
    expect(stop.urgent).toMatch(/emergency/i);
    expect(stop.urgent).toMatch(/chest pain/i);
  }
});

test('no supplement or caffeine advice, and dizziness means stop', () => {
  for (const id of READ_IDS) {
    for (const q of READS[id].questions) {
      expect(q.question).not.toMatch(/coffee|caffeine|pre-?workout|supplement|shake/i);
    }
    const texts = [...READS[id].sections.map((s) => s.body), ...READS[id].questions.map((q) => q.answer)];
    for (const text of texts) {
      if (/dizz/i.test(text)) expect(text).toMatch(/stop/i);
    }
  }
});

test('pain is never answered with advice', () => {
  for (const id of READ_IDS) {
    for (const question of READS[id].questions) {
      if (/pain|hurt|injur|sharp/i.test(question.question)) expect(question.kind).toBe('stop');
    }
  }
  const stops = READS['sore-or-hurt'].questions.filter((question) => question.kind === 'stop');
  expect(stops).toHaveLength(1);
});

test('only real read ids count', () => {
  expect(isReadId('bench-setup')).toBe(true);
  expect(isReadId('nope')).toBe(false);
  expect(isReadId(undefined)).toBe(false);
  expect(isReadId(3)).toBe(false);
});

test('each coach has a series of four, in order', () => {
  expect(COACH_ORDER).toEqual(['rex', 'axel', 'luna', 'sage']);
  expect(seriesOf('rex')).toEqual(['how-heavy', 'reps-and-stopping', 'add-a-little', 'missed-workout']);
  expect(seriesOf('axel')).toEqual(['first-session', 'bench-setup', 'home-corner', 'machine-taken']);
  expect(seriesOf('luna')).toEqual(['sore-or-hurt', 'rest-days', 'sleep', 'easy-stretch']);
  expect(seriesOf('sage')).toEqual(['protein', 'around-training', 'breakfasts', 'water']);
  for (const coach of COACH_ORDER) {
    expect(seriesOf(coach).map((id) => READS[id].order)).toEqual([1, 2, 3, 4]);
  }
});

test('where a read fits, and when it comes out', () => {
  expect(READS['home-corner'].place).toBe('home');
  expect(READS['machine-taken'].place).toBe('gym');
  expect(READS.water.releasedOn).toBe('2026-12-14');
  for (const id of READ_IDS) {
    const { releasedOn } = READS[id];
    expect(releasedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isNaN(new Date(releasedOn).getTime())).toBe(false);
    expect(releasedOn >= LAUNCH).toBe(true);
    if (id !== 'water') expect(releasedOn).toBe(LAUNCH);
  }
});

test('a question can only lead to another real read', () => {
  const leads = READ_IDS.flatMap((id) =>
    READS[id].questions.filter((q) => q.leadsTo).map((q) => ({ id, to: q.leadsTo! })),
  );
  expect(leads.length).toBeGreaterThan(0);
  for (const { id, to } of leads) {
    expect(isReadId(to)).toBe(true);
    expect(to).not.toBe(id);
  }
});
