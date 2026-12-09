import { Stack } from 'expo-router';

import { colors } from '@/constants/theme';

/** Sign in, and resetting a forgotten password. */
export default function SignInLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
