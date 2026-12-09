import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import 'react-native-gesture-handler/jestSetup';

import { uncappedText } from '@/features/nutrition/test-utils';

import { appState, audioRoute, fake, permissionStatus, play, prepareSessionTests, renderSession, requestPermission, session, setVoiceActive } from './session-test-kit';
import { curlFrames, FRAME_MS } from './synthetic-frames';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
let mockBlur: (() => void) | undefined;
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
  useFocusEffect: (callback: () => () => void) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react');
    React.useEffect(() => {
      mockBlur = callback();
      return mockBlur;
    }, [callback]);
  },
  Redirect: ({ href }: { href: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return <Text>{`redirect to ${href}`}</Text>;
  },
}));
jest.mock('./pose-camera', () => ({ getPoseCamera: () => null }));

/** Presses a button whose handler waits on something the test settles later; `fireEvent` would wait for it. */
const pressAndLeaveOpen = (name: string) => act(async () => { void screen.getByRole('button', { name }).props.onClick({}); });

prepareSessionTests();
beforeEach(() => {
  mockBlur = undefined;
});

test('undetermined permission shows the ask; Turn on the camera asks iOS', async () => {
  session.status = 'undetermined';
  await renderSession();
  expect(screen.getByText('I need your camera to see your form')).toBeOnTheScreen();
  expect(screen.getByText('Video never leaves this phone')).toBeOnTheScreen();
  expect(screen.getByText('Your iPhone asks next. You can change it in Settings any time.')).toBeOnTheScreen();
  expect(screen.queryByTestId('pose-camera')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on the camera' }));
  expect(requestPermission).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('Get in frame')).toBeOnTheScreen();
  expect(screen.getByTestId('pose-camera')).toBeOnTheScreen();
});

test('Use the guide instead goes to the guide, and Back leaves without recording', async () => {
  session.status = 'undetermined';
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: 'Use the guide instead' }));
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/form-check/guide/[move]', params: { move: 'bicep-curl', side: 'left', goal: '10' } });
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(router.back).toHaveBeenCalled();
});

test('the guide gets the side and goal chosen in setup', async () => {
  session.status = 'undetermined';
  await renderSession({ side: 'right', goal: '12' });
  await fireEvent.press(screen.getByRole('button', { name: 'Use the guide instead' }));
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/form-check/guide/[move]', params: { move: 'bicep-curl', side: 'right', goal: '12' } });
  // A move with no side to choose sends none.
  await screen.unmount();
  jest.mocked(router.replace).mockClear();
  session.status = 'denied';
  await renderSession({ move: 'bodyweight-squat', side: 'left', goal: '15' });
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/form-check/guide/[move]', params: { move: 'bodyweight-squat', goal: '15', camera: 'off' } });
});

test('a refused iOS prompt lands on the guide with the camera banner, once', async () => {
  session.status = 'undetermined';
  // iOS reports denied from then on.
  requestPermission.mockImplementation(async () => {
    session.status = 'denied';
    return false;
  });
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on the camera' }));
  // Let the ask finish and the screen draw again.
  await act(async () => {});
  await act(() => jest.advanceTimersByTime(1000));
  expect(router.replace).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/form-check/guide/[move]', params: { move: 'bicep-curl', side: 'left', goal: '10', camera: 'off' } });
  expect(permissionStatus).toHaveBeenCalledTimes(1);
});

test('granted skips the ask', async () => {
  await renderSession();
  expect(screen.queryByText('I need your camera to see your form')).toBeNull();
  expect(screen.getByText('Get in frame')).toBeOnTheScreen();
  expect(screen.getByText('Bicep curl · left arm · 10 reps')).toBeOnTheScreen();
  expect(session.camera?.active).toBe(true);
  expect(session.camera?.style).toEqual({ position: 'absolute', width: 1, height: 1, opacity: 0 });
});

test.each(['denied', 'restricted'] as const)('%s lands on the guide with the camera banner', async value => {
  session.status = value;
  await renderSession();
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/form-check/guide/[move]', params: { move: 'bicep-curl', side: 'left', goal: '10', camera: 'off' } });
  expect(screen.queryByTestId('pose-camera')).toBeNull();
});

test('no camera integration (Android/web) goes straight to the guide', async () => {
  await renderSession({}, null);
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/form-check/guide/[move]', params: { move: 'bicep-curl', side: 'left', goal: '10', camera: 'off' } });
});

test('an unknown move redirects to the library', async () => {
  await renderSession({ move: 'nope' });
  expect(screen.getByText('redirect to /form-check')).toBeOnTheScreen();
});

test('away before the set has started, the camera stops; back, it starts afresh on Get in frame', async () => {
  await renderSession();
  const frames = curlFrames(0, { lead: 12_000 });
  await play(4, frames);
  expect(screen.getByLabelText('In view: done')).toBeOnTheScreen();
  await act(() => appState('inactive'));
  expect(screen.queryByTestId('pose-camera')).toBeNull();
  await act(() => appState('active'));
  // Nothing to pick up yet, and the phone may have moved: the checks start again.
  expect(screen.queryByText('Pick up where you left off?')).toBeNull();
  expect(screen.getByText('Get in frame')).toBeOnTheScreen();
  expect(screen.getByLabelText('In view: not yet')).toBeOnTheScreen();
  expect(screen.getByTestId('pose-camera')).toBeOnTheScreen();
  // The same from the countdown, and the set still starts from there.
  await play(12, frames.slice(4));
  expect(screen.getByText('Get into position')).toBeOnTheScreen();
  await act(() => appState('background'));
  expect(screen.queryByTestId('pose-camera')).toBeNull();
  await act(() => appState('active'));
  expect(screen.getByText('Get in frame')).toBeOnTheScreen();
  expect(screen.getByTestId('pose-camera')).toBeOnTheScreen();
  await play(34, frames.slice(16));
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
});

test('blur stops the camera', async () => {
  await renderSession();
  await act(() => mockBlur?.());
  expect(screen.queryByTestId('pose-camera')).toBeNull();
});

test('a native status message stops the camera, and asks to pick up even before the set starts', async () => {
  await renderSession();
  await act(() => session.camera?.onStatus({ nativeEvent: { message: 'Camera interrupted.' } }));
  expect(screen.queryByTestId('pose-camera')).toBeNull();
  // Only Carry on starts the camera again, so it waits for a tap.
  expect(screen.getByText('Pick up where you left off?')).toBeOnTheScreen();
});

test('inactive during the ask keeps the ask, and the answer still counts', async () => {
  session.status = 'undetermined';
  let answer: (granted: boolean) => void = () => {};
  requestPermission.mockReturnValue(new Promise<boolean>(resolve => { answer = resolve; }));
  await renderSession();
  await pressAndLeaveOpen('Turn on the camera');
  await act(() => appState('inactive'));
  await act(() => appState('active'));
  await act(async () => answer(true));
  expect(await screen.findByText('Get in frame')).toBeOnTheScreen();
});

test('background during the ask cancels it, and a late answer is ignored', async () => {
  session.status = 'undetermined';
  let answer: (granted: boolean) => void = () => {};
  requestPermission.mockReturnValue(new Promise<boolean>(resolve => { answer = resolve; }));
  await renderSession();
  await pressAndLeaveOpen('Turn on the camera');
  await act(() => appState('background'));
  await act(async () => answer(true));
  expect(screen.getByText('I need your camera to see your form')).toBeOnTheScreen();
  expect(screen.queryByTestId('pose-camera')).toBeNull();
});

test('frames tick the four checks green and start the countdown', async () => {
  await renderSession();
  expect(screen.getByText('Step back a little')).toBeOnTheScreen();
  await play(3);
  expect(screen.queryByText('Step back a little')).toBeNull();
  expect(screen.getByLabelText('Steady: done')).toBeOnTheScreen();
  expect(screen.getByLabelText('In view: done')).toBeOnTheScreen();
  expect(screen.getByLabelText('Light: done')).toBeOnTheScreen();
  expect(screen.getByLabelText('Only you: done')).toBeOnTheScreen();
  await play(11);
  expect(screen.getByText('Get into position')).toBeOnTheScreen();
  expect(screen.getByLabelText('Starting in 3')).toBeOnTheScreen();
  expect(screen.getByTestId('pose-camera')).toBeOnTheScreen();
});

test('the countdown runs 3, 2, 1 and then the set is live', async () => {
  await renderSession();
  const still = curlFrames(0, { lead: 0 })[0].frame;
  // Standing still, a frame every 125 ms.
  const stand = async (ms: number) => {
    for (let t = 0; t < ms; t += FRAME_MS) {
      await act(() => session.camera?.onPose({ nativeEvent: still }));
      await act(() => jest.advanceTimersByTime(FRAME_MS));
    }
  };
  // About a second to be ready, then the countdown starts on 3 and counts a step a second.
  await stand(1000);
  expect(screen.getByLabelText('Starting in 3')).toBeOnTheScreen();
  await stand(1000);
  expect(screen.getByLabelText('Starting in 2')).toBeOnTheScreen();
  await stand(1000);
  expect(screen.getByLabelText('Starting in 1')).toBeOnTheScreen();
  await stand(1000);
  expect(screen.queryByText('Get into position')).toBeNull();
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
  expect(screen.getByLabelText('0 of 10 reps')).toBeOnTheScreen();
  expect(screen.getByTestId('pose-camera')).toBeOnTheScreen();
});

test('Cancel during Get in frame goes back and records nothing', async () => {
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(router.back).toHaveBeenCalled();
});

test("going back doesn't flash Pick up where you left off on the way out", async () => {
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  // Going back blurs the screen as it slides away.
  await act(() => mockBlur?.());
  expect(screen.queryByText('Pick up where you left off?')).toBeNull();
  expect(screen.getByText('Get in frame')).toBeOnTheScreen();
});

test('demo=1 plays synthetic frames in dev, with no camera mounted', async () => {
  await renderSession({ demo: '1' });
  expect(screen.queryByTestId('pose-camera')).toBeNull();
  expect(screen.getByText('Get in frame')).toBeOnTheScreen();
  await act(() => jest.advanceTimersByTime(2000));
  await act(() => jest.advanceTimersByTime(2000));
  expect(screen.getByText('Get into position')).toBeOnTheScreen();
  await act(() => jest.advanceTimersByTime(5000));
  expect(screen.queryByText('Get in frame')).toBeNull();
  expect(screen.queryByText('Get into position')).toBeNull();
});

test('the goal falls back to the profile goal when the param is missing or invalid', async () => {
  await renderSession({ goal: 'lots' });
  expect(screen.getByText('Bicep curl · left arm · 10 reps')).toBeOnTheScreen();
});

test('text is capped', async () => {
  session.status = 'undetermined';
  await renderSession();
  expect(uncappedText()).toEqual([]);
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on the camera' }));
  await screen.findByText('Get in frame');
  expect(uncappedText()).toEqual([]);
  await play(14);
  expect(screen.getByText('3')).toBeOnTheScreen();
  expect(uncappedText(['3'])).toEqual([]);
  // Stand still through the countdown to the live set; its count is a display numeral.
  const still = curlFrames(0, { lead: 0 })[0].frame;
  for (let t = 0; t < 3000; t += FRAME_MS) {
    await act(() => session.camera?.onPose({ nativeEvent: still }));
    await act(() => jest.advanceTimersByTime(FRAME_MS));
  }
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
  expect(uncappedText(['0', '/ 10'])).toEqual([]);
});

test("Get in frame shows Axel's voice, and the chip opens the voice sheet", async () => {
  await renderSession();
  expect(screen.getByText('Axel: out loud')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: "Axel's voice: out loud. Change" }));
  expect(screen.getByText("Axel's voice and cues")).toBeOnTheScreen();
  expect(screen.getByText('Cues for bicep curl')).toBeOnTheScreen();
  expect(uncappedText()).toEqual([]);
  await fireEvent.press(screen.getByRole('radio', { name: 'Off' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByText("Axel's voice and cues")).toBeNull();
  expect(await screen.findByText('Axel: off')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: "Test Axel's voice" })).toBeDisabled();
});

test("Test on Get in frame says Axel's line", async () => {
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: "Test Axel's voice" }));
  expect(Speech.speak).toHaveBeenCalledTimes(1);
  expect(Speech.speak).toHaveBeenCalledWith("Hi, it's Axel. This is how loud I'll be.", expect.objectContaining({ language: 'en' }));
});

test('Test says connect headphones when headphones-only and on the speaker', async () => {
  await renderSession({}, fake(), { settings: { voice: 'headphones' } });
  expect(screen.getByText('Axel: headphones')).toBeOnTheScreen();
  expect(audioRoute).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: "Test Axel's voice" }));
  expect(screen.getByText('Connect headphones to hear Axel.')).toBeOnTheScreen();
  expect(Speech.speak).not.toHaveBeenCalled();
  expect(uncappedText()).toEqual([]);
  // Headphones in while away: the route is read again on the way back, and Test speaks.
  session.route = 'headphones';
  await act(() => appState('inactive'));
  await act(() => appState('active'));
  expect(audioRoute).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Get in frame')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: "Test Axel's voice" }));
  expect(screen.queryByText('Connect headphones to hear Axel.')).toBeNull();
  expect(Speech.speak).toHaveBeenCalledWith("Hi, it's Axel. This is how loud I'll be.", expect.anything());
});

test('the countdown waits while the voice sheet is open', async () => {
  await renderSession();
  const frames = curlFrames(0, { lead: 6000 });
  await fireEvent.press(screen.getByRole('button', { name: "Axel's voice: out loud. Change" }));
  // Long past the second it usually takes: the checks keep up underneath, but nothing starts.
  await play(20, frames);
  expect(screen.getByLabelText('In view: done')).toBeOnTheScreen();
  expect(screen.queryByText('Get into position')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  // Closed, it takes a fresh second of all four checks.
  await play(7, frames.slice(20));
  expect(screen.queryByText('Get into position')).toBeNull();
  await play(2, frames.slice(27));
  expect(screen.getByText('Get into position')).toBeOnTheScreen();
});

test('Test takes the audio session for its line, as the set does', async () => {
  const line = "Hi, it's Axel. This is how loud I'll be.";
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: "Test Axel's voice" }));
  expect(Speech.speak).toHaveBeenCalledWith(line, expect.anything());
  expect(setVoiceActive.mock.calls).toEqual([[true]]);
  // Let go once the line has been said.
  const [, options] = jest.mocked(Speech.speak).mock.calls[0];
  await act(() => options?.onDone?.());
  expect(setVoiceActive.mock.calls).toEqual([[true], [false]]);
  // From the sheet too; a line that never reports back is let go 4 s on.
  await fireEvent.press(screen.getByRole('button', { name: "Axel's voice: out loud. Change" }));
  await fireEvent.press(screen.getByRole('button', { name: 'Test voice' }));
  expect(setVoiceActive.mock.calls).toEqual([[true], [false], [true]]);
  await act(() => jest.advanceTimersByTime(3900));
  expect(setVoiceActive).toHaveBeenCalledTimes(3);
  await act(() => jest.advanceTimersByTime(100));
  expect(setVoiceActive.mock.calls).toEqual([[true], [false], [true], [false]]);
});

test('Test leaves the audio session alone when Axel would be quiet', async () => {
  await renderSession({}, fake(), { settings: { voice: 'headphones' } });
  await fireEvent.press(screen.getByRole('button', { name: "Test Axel's voice" }));
  expect(screen.getByText('Connect headphones to hear Axel.')).toBeOnTheScreen();
  expect(setVoiceActive).not.toHaveBeenCalled();
});

test("a test line still being said as the set goes live doesn't let go of the set's audio session", async () => {
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: "Test Axel's voice" }));
  const [, options] = jest.mocked(Speech.speak).mock.calls[0];
  // Standing still through the checks and the countdown, a frame every 125 ms.
  const frames = curlFrames(0, { lead: 12_000 });
  await play(34, frames);
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
  expect(setVoiceActive).toHaveBeenLastCalledWith(true);
  setVoiceActive.mockClear();
  // The line ends, and the 4 s fallback passes, with the set still live.
  await act(() => options?.onDone?.());
  await play(40, frames.slice(34));
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
  expect(setVoiceActive).not.toHaveBeenCalled();
});

test("pressing Test again while its line plays keeps the audio session for the second line", async () => {
  await renderSession();
  const test = () => fireEvent.press(screen.getByRole('button', { name: "Test Axel's voice" }));
  await test();
  await test();
  const [[, first], [, second]] = jest.mocked(Speech.speak).mock.calls;
  // The first line, cut off by the second, reports in late.
  await act(() => first?.onStopped?.());
  expect(setVoiceActive.mock.calls).toEqual([[true]]);
  await act(() => second?.onDone?.());
  expect(setVoiceActive.mock.calls).toEqual([[true], [false]]);
});

test('a test line from before a settings change reporting in late keeps the session for the newer one', async () => {
  session.route = 'headphones';
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: "Test Axel's voice" }));
  // A change in the sheet makes a new voice; Test there speaks with it.
  await fireEvent.press(screen.getByRole('button', { name: "Axel's voice: out loud. Change" }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Headphones' }));
  expect(await screen.findByText('Axel: headphones')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Test voice' }));
  const [[, first], [, second]] = jest.mocked(Speech.speak).mock.calls;
  await act(() => first?.onStopped?.());
  expect(setVoiceActive.mock.calls).toEqual([[true]]);
  await act(() => second?.onDone?.());
  expect(setVoiceActive.mock.calls).toEqual([[true], [false]]);
});
