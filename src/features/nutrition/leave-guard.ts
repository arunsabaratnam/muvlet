import { useNavigation, useNavigationContainerRef } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useEffectEvent, useRef } from 'react';
import { Alert } from 'react-native';

type LeaveGuardOptions = {
  /** Runs once, whenever the screen really goes: to delete a photo nobody kept, say. */
  onLeave?: () => void;
  title?: string;
  message?: string;
};

/**
 * Asks before leaving would throw away what's been made or changed here: Back, swiping back and
 * swiping a sheet down all stop at "Discard changes?". Leaving with nothing to lose asks
 * nothing. `allowLeave()` lets a save that worked close the screen without asking.
 */
export function useLeaveGuard(
  dirty: boolean,
  {
    onLeave,
    title = 'Discard changes?',
    message = "What you've changed here won't be kept.",
  }: LeaveGuardOptions = {},
) {
  const navigation = useNavigation();
  // Leaves are sent again from the top: a screen's own navigation would tag them as its own, and
  // the root stack drops one aimed past it (dismissTo('/food') from inside the logging sheet).
  const root = useNavigationContainerRef();
  const allowed = useRef(false);
  // The latest onLeave, for the leave the guard lets through.
  const latestOnLeave = useRef(onLeave);
  useEffect(() => {
    latestOnLeave.current = onLeave;
  });

  usePreventRemove(dirty, ({ data }) => {
    // Sent again, the same leave isn't stopped a second time.
    const go = () => {
      latestOnLeave.current?.();
      root.dispatch(data.action);
    };
    if (allowed.current) {
      go();
      return;
    }
    Alert.alert(title, message, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: go },
    ]);
  });

  // Leaving with nothing to lose: just tidy up.
  const unguarded = useEffectEvent(() => {
    if (!dirty) onLeave?.();
  });
  useEffect(() => navigation.addListener('beforeRemove', () => unguarded()), [navigation]);

  return {
    allowLeave: () => {
      allowed.current = true;
    },
  };
}
