import { Stack } from 'expo-router';

import { remountOnTextSize } from '@/components/remount-on-text-size';
import { colors } from '@/constants/theme';
import { ForYouProvider } from '@/features/for-you/store';

/** Today and the For you pages it opens, so they keep the tab bar and a back link. */
export default function TodayLayout() {
  return (
    <ForYouProvider>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
        // Screens redraw when the text size changes, so nothing clips.
        screenLayout={remountOnTextSize}
      />
    </ForYouProvider>
  );
}
