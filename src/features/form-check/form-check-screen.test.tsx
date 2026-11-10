import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import FormCheckScreen from './form-check-screen';
import type { PoseCameraProps } from './pose-camera';

// Cold React Native view/permission-message initialization can exceed 5 s on CI.
jest.setTimeout(15000);

let mockSupported = true;
const mockPermission = jest.fn<Promise<boolean>, []>();
let mockBlur: (() => void) | undefined;
let appStateListener: (state: AppStateStatus) => void;

jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => (() => void)) => {
    const React = jest.requireActual('react');
    React.useEffect(() => {
      mockBlur = callback();
      return mockBlur;
    }, [callback]);
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('./pose-camera', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  const Camera = (props: PoseCameraProps) => createElement(View, { ...props, testID: 'pose-preview' });
  return { getPoseCamera: () => mockSupported ? { Camera, requestPermission: mockPermission } : null };
});

beforeEach(() => {
  mockSupported = true;
  mockPermission.mockReset().mockResolvedValue(true);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, callback) => {
    appStateListener = callback;
    return { remove: jest.fn() };
  });
});
afterEach(() => { jest.restoreAllMocks(); });

test('denied permission never opens the camera and explains how to recover', async () => {
  mockPermission.mockResolvedValue(false);
  await render(<FormCheckScreen />);
  await fireEvent.press(screen.getByText('Open camera'));
  expect(screen.queryByTestId('pose-preview')).not.toBeOnTheScreen();
  expect(screen.getByText(/Camera access is off/)).toBeOnTheScreen();
});

test('a permission response after backgrounding cannot reopen the camera', async () => {
  mockPermission.mockImplementation(async () => {
    appStateListener('background');
    return true;
  });
  await render(<FormCheckScreen />);
  await fireEvent.press(screen.getByText('Open camera'));
  expect(screen.queryByTestId('pose-preview')).not.toBeOnTheScreen();
});

test('the permission dialog becoming inactive does not cancel permission', async () => {
  mockPermission.mockImplementation(async () => {
    appStateListener('inactive');
    appStateListener('active');
    return true;
  });
  await render(<FormCheckScreen />);
  await fireEvent.press(screen.getByText('Open camera'));
  expect(screen.getByTestId('pose-preview')).toBeOnTheScreen();
});

test.each(['background', 'blur', 'native-error', 'stop'])('%s releases the camera and requires an explicit restart', async reason => {
  await render(<FormCheckScreen />);
  await fireEvent.press(screen.getByText('Open camera'));
  await fireEvent.press(screen.getByText('Start session'));
  expect(screen.getByText('Stop session')).toBeOnTheScreen();
  if (reason === 'background') await act(() => appStateListener('background'));
  else if (reason === 'blur') await act(() => mockBlur?.());
  else if (reason === 'native-error') await fireEvent(screen.getByTestId('pose-preview'), 'status', { nativeEvent: { message: 'Camera interrupted.' } });
  else await fireEvent.press(screen.getByText('Stop session'));
  expect(screen.queryByTestId('pose-preview')).not.toBeOnTheScreen();
  expect(screen.queryByText('Stop session')).not.toBeOnTheScreen();
  if (reason === 'background') await act(() => appStateListener('active'));
  expect(screen.queryByTestId('pose-preview')).not.toBeOnTheScreen();
});

test('missing native integration explains the build requirement without a fake session', async () => {
  mockSupported = false;
  await render(<FormCheckScreen />);
  expect(screen.getByText(/Install a development build containing MuvletPose/)).toBeOnTheScreen();
  expect(screen.queryByText('Open camera')).not.toBeOnTheScreen();
});
