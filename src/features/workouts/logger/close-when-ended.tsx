import { router, useNavigation } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useOptionalWorkouts } from '../data/store';

/**
 * Closes the workout's full-screen modal once there's no workout in it: saved, thrown away, or
 * opened by a link with none running. The one place that closes it, so a save that ends the
 * workout never closes it twice, and the modal (which can't be swiped away) is never left blank.
 */
export function CloseWhenEnded() {
  const store = useOptionalWorkouts();
  const navigation = useNavigation();
  const closed = useRef(false);
  const ended = store !== null && store.live === null;

  useEffect(() => {
    if (!ended || closed.current) return;
    closed.current = true;
    if (navigation.canGoBack()) navigation.goBack();
    else router.replace('/');
  }, [ended, navigation]);

  return null;
}
