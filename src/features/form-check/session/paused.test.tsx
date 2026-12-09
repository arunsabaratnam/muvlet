import { moveById } from '../moves/profiles';
import type { RepRecord } from '../store';
import { soFar } from './paused';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => jest.requireActual('react-native-reanimated/mock'));

const curl = moveById('bicep-curl')!;
const squat = moveById('bodyweight-squat')!;
const rep = (...cues: string[]): RepRecord => ({ range: 1, cues });

test('the so far line: nothing before a rep, then clean or what came up most', () => {
  expect(soFar(curl, [])).toBeUndefined();
  expect(soFar(curl, [rep(), rep()])).toBe('Clean so far.');
  // The first watched cue that never came up, then the one seen most.
  expect(soFar(curl, [rep('elbow-drift'), rep('elbow-drift', 'torso-swing'), rep()])).toBe('Lowered slowly. Elbow drifted forward on 2 reps.');
  expect(soFar(curl, [rep('torso-swing')])).toBe('Elbow stayed by your side. Torso swung on 1 rep.');
  // Every watched cue came up: only what came up most, the earlier one on a tie.
  expect(soFar(curl, [rep('too-fast', 'torso-swing'), rep('elbow-drift', 'too-fast'), rep('torso-swing')])).toBe('Torso swung on 2 reps.');
  // A safety cue counts as seen but never as the clean one.
  expect(soFar(squat, [rep('knees-in'), rep('knees-in')])).toBe('Stood all the way up. Knees came in on 2 reps.');
});

test('the so far line leaves muted cues out', () => {
  expect(soFar(curl, [rep('elbow-drift'), rep()], ['elbow-drift'])).toBe('Clean so far.');
  // A muted cue is never the clean one either.
  expect(soFar(curl, [rep('torso-swing')], ['elbow-drift'])).toBe('Lowered slowly. Torso swung on 1 rep.');
});
