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

test('the audio route comes from the module, and a build from before audioRoute says speaker', async () => {
  const route = jest.fn(async () => 'headphones');
  nativeModule.mockReturnValue({ requestPermission: jest.fn(), permissionStatus: () => 'granted', audioRoute: route });
  expect(await getPoseCamera()?.audioRoute()).toBe('headphones');
  route.mockResolvedValue('speaker');
  expect(await getPoseCamera()?.audioRoute()).toBe('speaker');
  // A read that fails is the speaker too.
  route.mockRejectedValue(new Error('no session'));
  expect(await getPoseCamera()?.audioRoute()).toBe('speaker');
  nativeModule.mockReturnValue({ requestPermission: jest.fn(), permissionStatus: () => 'granted' });
  expect(await getPoseCamera()?.audioRoute()).toBe('speaker');
});

test('setVoiceActive reaches the module, and does nothing on a build from before it', () => {
  const setVoiceActive = jest.fn();
  nativeModule.mockReturnValue({ requestPermission: jest.fn(), permissionStatus: () => 'granted', setVoiceActive });
  getPoseCamera()?.setVoiceActive(true);
  getPoseCamera()?.setVoiceActive(false);
  expect(setVoiceActive.mock.calls).toEqual([[true], [false]]);
  nativeModule.mockReturnValue({ requestPermission: jest.fn(), permissionStatus: () => 'granted' });
  expect(() => getPoseCamera()?.setVoiceActive(true)).not.toThrow();
});
