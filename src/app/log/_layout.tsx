import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { remountOnTextSize } from '@/components/remount-on-text-size';
import { colors } from '@/constants/theme';
import { MealDraftProvider } from '@/features/nutrition/photos/meal-draft';

/**
 * Logging screens, in a sheet over the tabs that closes back to where it was opened. The sheet
 * measures its own safe area: the app's is the whole screen's, not the sheet's.
 */
export default function LogLayout() {
  return (
    <SafeAreaProvider>
      {/* A photo meal's foods, while Search and food pages add to it. */}
      <MealDraftProvider>
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
          // Screens redraw when the text size changes, so nothing clips. The photo meal's
          // draft lives above, so it survives.
          screenLayout={remountOnTextSize}
        />
      </MealDraftProvider>
    </SafeAreaProvider>
  );
}
