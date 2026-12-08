import { Stack } from 'expo-router';

import { colors } from '@/constants/theme';

/** Food and the pages it opens, so they keep the tab bar and a back link. */
export default function FoodLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
