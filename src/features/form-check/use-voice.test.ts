import { speechSpeaker } from './use-voice';

// The native module is there, but a call into it still fails.
jest.mock('expo-speech', () => {
  const fails = () => {
    throw new Error('Speech failed');
  };
  return { speak: jest.fn(fails), stop: jest.fn(fails) };
});

test("a speech call that throws ends the line instead of the set", () => {
  const onDone = jest.fn();
  expect(() => speechSpeaker().speak('Set done.', onDone)).not.toThrow();
  // The line counts as said, so whatever waits on it carries on.
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(() => speechSpeaker().stop()).not.toThrow();
});
