import { Stack } from 'expo-router';

import { remountOnTextSize } from '@/components/remount-on-text-size';
import { colors } from '@/constants/theme';
import { FormCheckProvider } from '@/features/form-check/store';

/** Form check and the pages it opens: setup, the set, the recap and the guide. */
export default function FormCheckLayout() {
  return (
    <FormCheckProvider>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
        // Screens redraw when the text size changes, so nothing clips.
        screenLayout={remountOnTextSize}>
        {/* No swipe back mid-set: it ends with Cancel before it starts, or from Paused, which keeps the reps. */}
        <Stack.Screen name="session/[move]" options={{ gestureEnabled: false }} />
      </Stack>
    </FormCheckProvider>
  );
}
