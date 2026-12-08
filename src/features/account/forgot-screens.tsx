import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { Button } from '@/components/ui';
import { coachColors } from '@/constants/theme';
import { isEmail } from '@/features/onboarding/sign-up-step';
import { useBusy } from '@/lib/use-busy';

import { AuthFrame, authText } from './auth-frame';
import { useAuth } from './auth-provider';
import { CodeScreen } from './code-screen';
import { ERROR_TEXT } from './errors';
import { leaveSignIn } from './sign-in-screen';
import { TextField } from './text-field';

/* Forgot password: an 8-digit code to the email, then a new password (spec D5). */

export function ForgotScreen() {
  const auth = useAuth();
  const { busy, run } = useBusy();
  const { email: typed = '' } = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typed);
  const [error, setError] = useState('');

  function sendCode() {
    return run(async () => {
      setError('');
      const address = email.trim();
      const result = await auth.sendCode(address, 'recovery');
      if (result.ok) router.push({ pathname: '/sign-in/code', params: { email: address } });
      else setError(ERROR_TEXT[result.error]);
    });
  }

  return (
    <AuthFrame title="Reset your password">
      <Text style={authText.body}>We&apos;ll email you an 8-digit code to choose a new one.</Text>
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={authText.error}>
          {error}
        </Text>
      ) : null}
      <Button title="Send code" color={coachColors.rex} disabled={!isEmail(email) || busy} onPress={sendCode} />
    </AuthFrame>
  );
}

/** The code from Forgot password, or from a sign-up that was never finished (Sign in sends both). */
export function SignInCodeScreen() {
  const { email = '', type } = useLocalSearchParams<{ email?: string; type?: string }>();
  // A sign-up code signs the person in, as after any sign-in.
  if (type === 'signup') return <CodeScreen email={email} type="signup" onVerified={leaveSignIn} />;
  // A recovery code signs the person in too, so the new password can be saved straight after.
  return <CodeScreen email={email} type="recovery" onVerified={() => router.replace('/sign-in/new-password')} />;
}

export function NewPasswordScreen() {
  const auth = useAuth();
  const { busy, run } = useBusy();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  function save() {
    return run(async () => {
      setError('');
      const result = await auth.setPassword(password);
      if (!result.ok) return setError(ERROR_TEXT[result.error]);
      leaveSignIn({ consent: auth.status === 'signedIn' ? auth.consent : 'unknown' });
    });
  }

  return (
    <AuthFrame title="Choose a new password">
      <TextField
        label="New password"
        value={password}
        onChangeText={setPassword}
        placeholder="8 or more characters"
        autoComplete="new-password"
        textContentType="newPassword"
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Text style={authText.body}>Use 8 or more characters.</Text>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={authText.error}>
          {error}
        </Text>
      ) : null}
      <Button title="Save password" color={coachColors.rex} disabled={password.length < 8 || busy} onPress={save} />
    </AuthFrame>
  );
}
