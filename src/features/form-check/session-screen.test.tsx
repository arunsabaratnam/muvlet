import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { createElement, type ReactNode } from 'react';
import { AppState, View, type AppStateStatus } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { foodDb, uncappedText } from '@/features/nutrition/test-utils';
import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { DbContext } from '@/lib/db/context';
import { serialized } from '@/lib/db/serial';

import type { PermissionStatus, PoseCameraProps } from './pose-camera';
import { SessionScreen } from './session-screen';
import { FormCheckProvider } from './store';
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

const params = useLocalSearchParams as jest.Mock;
let appState: (state: AppStateStatus) => void;
let camera: PoseCameraProps | undefined;
let status: PermissionStatus;
const requestPermission = jest.fn<Promise<boolean>, []>();
const permissionStatus = jest.fn(() => status);

const fake = () => ({
  Camera: (props: PoseCameraProps) => {
    camera = props;
    return createElement(View, { testID: 'pose-camera' });
  },
  requestPermission,
  permissionStatus,
});

async function renderSession(route: Record<string, string> = {}, cam: ReturnType<typeof fake> | null = fake()) {
  params.mockReturnValue({ move: 'bicep-curl', side: 'left', goal: '10', ...route });
  const db = await foodDb({ answers: { goal: 'Get stronger' } });
  const wrap = ({ children }: { children: ReactNode }) => (
    <DbContext value={serialized(db)}>
      <NutritionSettingsProvider>
        <FormCheckProvider>{children}</FormCheckProvider>
      </NutritionSettingsProvider>
    </DbContext>
  );
  await render(<SessionScreen camera={cam} />, { wrapper: wrap });
}

/** Sends the frames to the mounted camera, one every 125 ms of the (fake) clock. */
async function play(count: number, frames = curlFrames(0, { lead: 6000 })) {
  for (let i = 0; i < count; i++) {
    await act(() => camera?.onPose({ nativeEvent: frames[i].frame }));
    await act(() => jest.advanceTimersByTime(FRAME_MS));
  }
}

/** Presses a button whose handler waits on something the test settles later; `fireEvent` would wait for it. */
const pressAndLeaveOpen = (name: string) => act(async () => { void screen.getByRole('button', { name }).props.onClick({}); });

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.setSystemTime(1_000_000);
  status = 'granted';
  camera = undefined;
  mockBlur = undefined;
  requestPermission.mockReset().mockResolvedValue(true);
  permissionStatus.mockReset().mockImplementation(() => status);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, callback) => {
    appState = callback;
    return { remove: jest.fn() };
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('undetermined permission shows the ask; Turn on the camera asks iOS', async () => {
  status = 'undetermined';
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
  status = 'undetermined';
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: 'Use the guide instead' }));
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/form-check/guide/[move]', params: { move: 'bicep-curl' } });
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(router.back).toHaveBeenCalled();
});

test('a refused iOS prompt lands on the guide with the camera banner, once', async () => {
  status = 'undetermined';
  // iOS reports denied from then on.
  requestPermission.mockImplementation(async () => {
    status = 'denied';
    return false;
  });
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on the camera' }));
  // Let the ask finish and the screen draw again.
  await act(async () => {});
  await act(() => jest.advanceTimersByTime(1000));
  expect(router.replace).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/form-check/guide/[move]', params: { move: 'bicep-curl', camera: 'off' } });
  expect(permissionStatus).toHaveBeenCalledTimes(1);
});

test('granted skips the ask', async () => {
  await renderSession();
  expect(screen.queryByText('I need your camera to see your form')).toBeNull();
  expect(screen.getByText('Get in frame')).toBeOnTheScreen();
  expect(screen.getByText('Bicep curl · left arm · 10 reps')).toBeOnTheScreen();
  expect(camera?.active).toBe(true);
  expect(camera?.style).toEqual({ position: 'absolute', width: 1, height: 1, opacity: 0 });
});

test.each(['denied', 'restricted'] as const)('%s lands on the guide with the camera banner', async value => {
  status = value;
  await renderSession();
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/form-check/guide/[move]', params: { move: 'bicep-curl', camera: 'off' } });
  expect(screen.queryByTestId('pose-camera')).toBeNull();
});

test('no camera integration (Android/web) goes straight to the guide', async () => {
  await renderSession({}, null);
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/form-check/guide/[move]', params: { move: 'bicep-curl', camera: 'off' } });
});

test('an unknown move redirects to the library', async () => {
  await renderSession({ move: 'nope' });
  expect(screen.getByText('redirect to /form-check')).toBeOnTheScreen();
});

test('inactive during Get in frame unmounts the camera', async () => {
  await renderSession();
  expect(screen.getByTestId('pose-camera')).toBeOnTheScreen();
  await act(() => appState('inactive'));
  expect(screen.queryByTestId('pose-camera')).toBeNull();
  await act(() => appState('active'));
  expect(screen.queryByTestId('pose-camera')).toBeNull();
});

test('blur stops the camera', async () => {
  await renderSession();
  await act(() => mockBlur?.());
  expect(screen.queryByTestId('pose-camera')).toBeNull();
});

test('a native status message stops the camera', async () => {
  await renderSession();
  await act(() => camera?.onStatus({ nativeEvent: { message: 'Camera interrupted.' } }));
  expect(screen.queryByTestId('pose-camera')).toBeNull();
});

test('inactive during the ask keeps the ask, and the answer still counts', async () => {
  status = 'undetermined';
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
  status = 'undetermined';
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
      await act(() => camera?.onPose({ nativeEvent: still }));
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
  expect(screen.getByText('live')).toBeOnTheScreen();
  expect(screen.getByText('0')).toBeOnTheScreen();
  expect(screen.getByTestId('pose-camera')).toBeOnTheScreen();
});

test('Cancel during Get in frame goes back and records nothing', async () => {
  await renderSession();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(router.back).toHaveBeenCalled();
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
  status = 'undetermined';
  await renderSession();
  expect(uncappedText()).toEqual([]);
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on the camera' }));
  await screen.findByText('Get in frame');
  expect(uncappedText()).toEqual([]);
  await play(14);
  expect(screen.getByText('3')).toBeOnTheScreen();
  expect(uncappedText(['3'])).toEqual([]);
  // Stand still through the countdown to the live placeholder; its count is a display numeral.
  const still = curlFrames(0, { lead: 0 })[0].frame;
  for (let t = 0; t < 3000; t += FRAME_MS) {
    await act(() => camera?.onPose({ nativeEvent: still }));
    await act(() => jest.advanceTimersByTime(FRAME_MS));
  }
  expect(screen.getByText('live')).toBeOnTheScreen();
  expect(uncappedText(['0'])).toEqual([]);
});
