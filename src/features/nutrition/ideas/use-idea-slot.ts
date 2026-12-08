import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { Slot } from '../log/types';

import { ideaSlot } from './pick';

// When the next meal changes: 10:30, 14:30, 21:00 and midnight, in minutes.
const CHANGES = [10 * 60 + 30, 14 * 60 + 30, 21 * 60, 24 * 60];

/**
 * The next meal, kept right while a screen stays open (Food sits in its tab all day) and when
 * the app comes back from the background.
 */
export function useIdeaSlot(): Slot {
  const [slot, setSlot] = useState(() => ideaSlot(new Date()));

  useEffect(() => {
    const refresh = () => setSlot(ideaSlot(new Date()));
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    const next = CHANGES.find((change) => change > minutes) ?? 24 * 60;
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, next);
    const timer = setTimeout(refresh, at.getTime() - now.getTime() + 1000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [slot]);

  return slot;
}
