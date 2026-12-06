import { coinFrame } from './coin';

test('face on, the coin is all face and no edge', () => {
  const frame = coinFrame(0, 12);
  expect(frame.faceScale).toBeCloseTo(1, 3);
  expect(frame.back).toBe(false);
  expect(frame.depth).toBeCloseTo(0, 3);
});

test('edge on, the coin is all edge', () => {
  const frame = coinFrame(90, 12);
  expect(frame.faceScale).toBeCloseTo(0, 3);
  expect(frame.depth).toBeCloseTo(12, 3);
});

test('part way round, it shows some face and some edge', () => {
  const frame = coinFrame(45, 12);
  expect(frame.faceScale).toBeCloseTo(0.7071, 3);
  expect(frame.depth).toBeCloseTo(8.485, 2);
  expect(frame.side).toBe(1);
  expect(frame.back).toBe(false);
});

test('past a quarter turn, the back comes round with the edge on the other side', () => {
  const frame = coinFrame(135, 12);
  expect(frame.back).toBe(true);
  expect(frame.side).toBe(-1);
});

test('two and a half turns lands on the back, face on', () => {
  const frame = coinFrame(900, 12);
  expect(frame.back).toBe(true);
  expect(frame.faceScale).toBeCloseTo(1, 3);
});
