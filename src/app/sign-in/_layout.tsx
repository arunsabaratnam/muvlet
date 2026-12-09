import { Stack } from 'expo-router';

import { colors } from '@/constants/theme';
import { useAuth } from '@/features/account/auth-provider';

/** Sign in, and resetting a forgotten password. */
export default function SignInLayout() {
  const auth = useAuth();
  // A Forgot password code signs the person in; choosing the new password is all that's left.
  const settingPassword = auth.status === 'signedIn' && auth.mustSetPassword;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Protected guard={!settingPassword}>
        <Stack.Screen name="index" />
        <Stack.Screen name="forgot" />
        <Stack.Screen name="code" />
      </Stack.Protected>
      <Stack.Protected guard={settingPassword}>
        <Stack.Screen name="new-password" />
      </Stack.Protected>
    </Stack>
  );
}
