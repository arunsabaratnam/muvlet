import { startDevFeed } from './dev-feed';
import { moveById } from './moves/profiles';
import type { PoseFrame } from './tracking';

beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(5000); });
afterEach(() => jest.useRealTimers());

test('replays standing still, then the move, each frame stamped fresh, until stopped', () => {
  const got: PoseFrame[] = [];
  const stop = startDevFeed(moveById('bicep-curl')!, frame => got.push(frame));
  jest.advanceTimersByTime(2000);
  expect(got.length).toBe(16);
  expect(got.every(frame => frame.people === 1)).toBe(true);
  expect(got[1].timestamp - got[0].timestamp).toBe(125);
  const before = got.length;
  stop();
  jest.advanceTimersByTime(1000);
  expect(got.length).toBe(before);
});
