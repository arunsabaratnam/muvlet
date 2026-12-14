import { BODY_ONLY, DEFAULT_ANSWERS, GYM_KIT, type Answers } from '@/features/onboarding/answers';

import { content } from '../content';
import { EQUIPMENT } from '../content/types';
import { profileOf } from './profile';

const answers = (change: Partial<Answers>): Answers => ({ ...DEFAULT_ANSWERS, ...change });
const everything = EQUIPMENT.filter((item) => item !== 'other');

test('a gym has every kind of kit', () => {
  const profile = profileOf(answers({ place: 'Gym', equipment: GYM_KIT }), content);
  expect(profile.place).toBe('gym');
  expect([...profile.kit].sort()).toEqual([...everything].sort());
});

test('home with dumbbells and a bench is a dumbbell home, without an incline bench', () => {
  const profile = profileOf(answers({ place: 'Home', equipment: ['Dumbbells', 'Bench'] }), content);
  expect(profile.place).toBe('home-dumbbells');
  expect(profile.kit.has('dumbbells')).toBe(true);
  expect(profile.kit.has('bench')).toBe(true);
  expect(profile.kit.has('incline-bench')).toBe(false);
});

test('home with just my body has only bodyweight', () => {
  const profile = profileOf(answers({ place: 'Home', equipment: [BODY_ONLY] }), content);
  expect(profile.place).toBe('home-none');
  expect([...profile.kit]).toEqual(['bodyweight']);
});

test('home with kettlebells and bands, but no dumbbells, is a no-dumbbell home that keeps its kit', () => {
  const profile = profileOf(answers({ place: 'Home', equipment: ['Kettlebells', 'Bands'] }), content);
  expect(profile.place).toBe('home-none');
  expect(profile.kit.has('kettlebell')).toBe(true);
  expect(profile.kit.has('bands')).toBe(true);
});

test('both places get the gym kit plus home items', () => {
  const profile = profileOf(answers({ place: 'Both', equipment: ['Kettlebells'] }), content);
  expect(profile.place).toBe('gym');
  expect([...profile.kit].sort()).toEqual([...everything].sort());
});

test('every profile can do bodyweight moves', () => {
  for (const place of ['Gym', 'Home', 'Both'] as const) {
    expect(profileOf(answers({ place, equipment: [] }), content).kit.has('bodyweight')).toBe(true);
  }
});

test('age comes from About you only when it was answered', () => {
  expect(profileOf(answers({ aboutDone: true, age: 16 }), content).age).toBe('teen');
  expect(profileOf(answers({ aboutDone: true, age: 30 }), content).age).toBe('adult');
  expect(profileOf(answers({ skippedAbout: true, age: 30 }), content).age).toBe('unknown');
  expect(profileOf(answers({ aboutDone: false, age: 30 }), content).age).toBe('unknown');
});

test('no answers gives the default answers, with days Monday-first', () => {
  const profile = profileOf(null, content);
  expect(profile.days).toEqual([0, 2, 4]);
  expect(profile.minutes).toBe(45);
  expect(profile.units).toBe('lb');
  expect(profile.time).toBe('Evening');
  expect(profile.place).toBe('gym');
});

test('keeps limits but drops "Nothing"', () => {
  expect(profileOf(answers({ limits: ['Nothing'] }), content).limits).toEqual([]);
  expect(profileOf(answers({ limits: ['Knees', 'Wrists'] }), content).limits).toEqual(['Knees', 'Wrists']);
});
