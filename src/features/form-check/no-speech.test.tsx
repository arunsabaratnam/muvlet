/**
 * A build from before expo-speech: the package loads, but its native module is missing, so any
 * call into it throws. Axel should stay quiet and the set run as usual.
 */
import { fireEvent, screen } from '@testing-library/react-native';
import * as Speech from 'expo-speech';
import 'react-native-gesture-handler/jestSetup';

import { play, prepareSessionTests, renderSession } from './session-test-kit';
import { curlFrames } from './synthetic-frames';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
  useFocusEffect: (callback: () => () => void) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react');
    React.useEffect(() => callback(), [callback]);
  },
  Redirect: () => null,
}));
jest.mock('./pose-camera', () => ({ getPoseCamera: () => null }));
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  requireOptionalNativeModule: (name: string) => (name === 'ExpoSpeech' ? null : jest.requireActual('expo').requireOptionalNativeModule(name)),
}));
jest.mock('expo-speech', () => {
  const missing = () => {
    throw new Error("Cannot find native module 'ExpoSpeech'");
  };
  return { speak: jest.fn(missing), stop: jest.fn(missing) };
});

prepareSessionTests();

test('with no speech module in the build, the set runs and Axel stays quiet', async () => {
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: "Test Axel's voice" }));
  // Through the countdown and a rep, with a cue, as Axel would say them.
  await play(69, curlFrames(1, { lead: 4500, drift: true }));
  expect(screen.getByLabelText('1 of 10 reps')).toBeOnTheScreen();
  await screen.unmount();
  expect(Speech.speak).not.toHaveBeenCalled();
  expect(Speech.stop).not.toHaveBeenCalled();
});
