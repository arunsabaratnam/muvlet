import { parseNumber } from './parse';

test('whole numbers and decimals with a point or a comma', () => {
  expect(parseNumber('450')).toBe(450);
  expect(parseNumber('1.5')).toBe(1.5);
  expect(parseNumber('1,5')).toBe(1.5);
  expect(parseNumber(' 12 ')).toBe(12);
});

test('a comma before three digits is a thousands separator', () => {
  expect(parseNumber('1,200')).toBe(1200);
  expect(parseNumber('12,500')).toBe(12500);
  expect(parseNumber('1,25')).toBe(1.25);
});

test('a lone point at either end still reads', () => {
  expect(parseNumber('.5')).toBe(0.5);
  expect(parseNumber('5.')).toBe(5);
});

test('blank, words and negatives are not numbers', () => {
  expect(parseNumber('')).toBeNull();
  expect(parseNumber('abc')).toBeNull();
  expect(parseNumber('-5')).toBeNull();
  expect(parseNumber('1.2.3')).toBeNull();
});
