import { requireNativeModule, requireNativeView } from 'expo';
import { Platform } from 'react-native';

import { getPoseCamera } from './pose-camera';

jest.mock('expo', () => ({ requireNativeModule: jest.fn(), requireNativeView: jest.fn() }));

const nativeModule = requireNativeModule as jest.Mock;
const nativeView = requireNativeView as jest.Mock;

beforeEach(() => {
  expect(Platform.OS).toBe('ios');
  nativeView.mockReturnValue(() => null);
});

test('a dev build from before permissionStatus counts as no camera', () => {
  nativeModule.mockReturnValue({ requestPermission: jest.fn() });
  expect(getPoseCamera()).toBeNull();
});

test('a build with permissionStatus gives the camera', () => {
  nativeModule.mockReturnValue({ requestPermission: jest.fn(), permissionStatus: () => 'granted' });
  expect(getPoseCamera()?.permissionStatus()).toBe('granted');
});
