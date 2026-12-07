import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';

/**
 * Logging screens, in a sheet over the tabs that closes back to where it was opened. The sheet
 * measures its own safe area: the app's is the whole screen's, not the sheet's.
 */
export default function LogLayout() {
  return (
    <SafeAreaProvider>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      />
    </SafeAreaProvider>
  );
}
