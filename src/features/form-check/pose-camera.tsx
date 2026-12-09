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
/** Where sound plays right now: headphones (wired, Bluetooth or AirPlay) or the phone's speaker. */
export type AudioRoute = 'headphones' | 'speaker';

// Resolve lazily: Expo Go, old builds, Android and web must not crash on import.
export function getPoseCamera(): {
  Camera: ComponentType<PoseCameraProps>;
  requestPermission: () => Promise<boolean>;
  /** The camera permission right now, without asking. */
  permissionStatus: () => PermissionStatus;
  /** The audio route right now; the speaker when the build can't say. */
  audioRoute: () => Promise<AudioRoute>;
  /**
   * Takes the audio session for spoken audio (so the silent switch doesn't mute Axel, and other
   * audio ducks) or lets it go. Nothing on a build from before it.
   */
  setVoiceActive: (active: boolean) => void;
} | null {
  if (Platform.OS !== 'ios') return null;
  try {
    const module = requireNativeModule<{
      requestPermission: () => Promise<boolean>;
      permissionStatus?: () => PermissionStatus;
      audioRoute?: () => Promise<string>;
      setVoiceActive?: (active: boolean) => void;
    }>('MuvletPose');
    // A dev build from before permissionStatus: no camera rather than a crash on the first read.
    if (typeof module.permissionStatus !== 'function') return null;
    const Camera = requireNativeView<PoseCameraProps>('MuvletPose');
    // A dev build from before audioRoute, or a read that fails, counts as the speaker.
    const audioRoute = async (): Promise<AudioRoute> => {
      if (typeof module.audioRoute !== 'function') return 'speaker';
      try {
        return (await module.audioRoute()) === 'headphones' ? 'headphones' : 'speaker';
      } catch {
        return 'speaker';
      }
    };
    const setVoiceActive = (active: boolean) => {
      if (typeof module.setVoiceActive === 'function') module.setVoiceActive(active);
    };
    return { Camera, requestPermission: () => module.requestPermission(), permissionStatus: () => module.permissionStatus!(), audioRoute, setVoiceActive };
  } catch {
    return null;
  }
}
