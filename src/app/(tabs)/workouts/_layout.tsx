import { Stack } from 'expo-router';

import { remountOnTextSize } from '@/components/remount-on-text-size';
import { colors } from '@/constants/theme';

/** Workouts and the pages it opens, so they keep the tab bar and a back link. */
export default function WorkoutsLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      // Screens redraw when the text size changes, so nothing clips.
      screenLayout={remountOnTextSize}
    />
  );
}
