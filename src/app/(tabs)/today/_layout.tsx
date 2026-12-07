import { Stack } from 'expo-router';

import { colors } from '@/constants/theme';
import { SavedReadsProvider } from '@/features/for-you/saved';

/** Today and the For you pages it opens, so they keep the tab bar and a back link. */
export default function TodayLayout() {
  return (
    <SavedReadsProvider>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      />
    </SavedReadsProvider>
  );
}
