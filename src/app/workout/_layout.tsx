import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { remountOnTextSize } from '@/components/remount-on-text-size';
import { colors } from '@/constants/theme';

/**
 * The workout in progress, over everything, with its own stack: an exercise's page and the
 * library open on top of the logger, not behind it.
 */
export default function WorkoutLayout() {
  return (
    <SafeAreaProvider>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
        screenLayout={remountOnTextSize}
      />
    </SafeAreaProvider>
  );
}
