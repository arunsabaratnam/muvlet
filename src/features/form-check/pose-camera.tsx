import { requireNativeModule, requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import { Platform, type ViewProps } from 'react-native';

import type { PoseFrame } from './tracking';

export type PoseCameraProps = ViewProps & {
  active: boolean;
  onPose: (event: { nativeEvent: PoseFrame }) => void;
  onStatus: (event: { nativeEvent: { message: string } }) => void;
};

// Resolve lazily: Expo Go, old builds, Android and web must not crash on import.
export function getPoseCamera(): {
  Camera: ComponentType<PoseCameraProps>;
  requestPermission: () => Promise<boolean>;
} | null {
  if (Platform.OS !== 'ios') return null;
  try {
    const module = requireNativeModule<{ requestPermission: () => Promise<boolean> }>('MuvletPose');
    const Camera = requireNativeView<PoseCameraProps>('MuvletPose');
    return { Camera, requestPermission: () => module.requestPermission() };
  } catch {
    return null;
  }
}
