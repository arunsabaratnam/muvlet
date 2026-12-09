import { requireNativeModule, requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import { Platform, type ViewProps } from 'react-native';

import type { PoseFrame } from './tracking';

export type PoseCameraProps = ViewProps & {
  active: boolean;
  onPose: (event: { nativeEvent: PoseFrame }) => void;
  onStatus: (event: { nativeEvent: { message: string } }) => void;
};

export type PermissionStatus = 'undetermined' | 'granted' | 'denied' | 'restricted';

// Resolve lazily: Expo Go, old builds, Android and web must not crash on import.
export function getPoseCamera(): {
  Camera: ComponentType<PoseCameraProps>;
  requestPermission: () => Promise<boolean>;
  /** The camera permission right now, without asking. */
  permissionStatus: () => PermissionStatus;
} | null {
  if (Platform.OS !== 'ios') return null;
  try {
    const module = requireNativeModule<{ requestPermission: () => Promise<boolean>; permissionStatus?: () => PermissionStatus }>('MuvletPose');
    // A dev build from before permissionStatus: no camera rather than a crash on the first read.
    if (typeof module.permissionStatus !== 'function') return null;
    const Camera = requireNativeView<PoseCameraProps>('MuvletPose');
    return { Camera, requestPermission: () => module.requestPermission(), permissionStatus: () => module.permissionStatus!() };
  } catch {
    return null;
  }
}
