import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';

import { Button } from '@/components/ui';
import { coachColors, colors, fonts } from '@/constants/theme';
import { isEmail } from '@/features/onboarding/sign-up-step';
import { useBusy } from '@/lib/use-busy';

import { AuthFrame, authText } from './auth-frame';
import { useAuth, type Consent } from './auth-provider';
import { ERROR_TEXT } from './errors';
import { SignInOptions } from './sign-in-options';
import { TextField } from './text-field';

/** After signing in: consent first if it hasn't been given (spec §12), otherwise Today. */
export function leaveSignIn({ consent }: { consent: Consent }) {
  router.replace(consent === 'needed' ? '/consent' : '/today');
}

/** "I already have an account": Apple, Google, or email and password (spec §12). */
export function SignInScreen() {
  const auth = useAuth();
  const { busy, run } = useBusy();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const passwordInput = useRef<TextInput>(null);
  const ready = isEmail(email) && password.length > 0;

  function signIn() {
    return run(async () => {
      setError('');
      const address = email.trim();
      const result = await auth.signIn(address, password);
      if (result.ok) return leaveSignIn(result);
      if (result.error === 'not_confirmed') {
        // Sign-up never got past the code, which lasts 15 minutes: a new one finishes it.
        const sent = await auth.sendCode(address, 'signup');
        if (sent.ok) return router.push({ pathname: '/sign-in/code', params: { email: address, type: 'signup' } });
        return setError(ERROR_TEXT[sent.error]);
      }
      setError(ERROR_TEXT[result.error]);
    });
  }

  return (
    <AuthFrame title="Welcome back">
      <SignInOptions consentRequired={false} onSignedIn={leaveSignIn} />
      <Text style={styles.or}>or with your email</Text>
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
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordInput.current?.focus()}
      />
      <TextField
        ref={passwordInput}
        label="Password"
        value={password}
        onChangeText={setPassword}
        autoComplete="current-password"
        textContentType="password"
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="go"
        onSubmitEditing={() => ready && signIn()}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={authText.error}>
          {error}
        </Text>
      ) : null}
      <Button title="Sign in" color={coachColors.rex} disabled={!ready || busy} onPress={signIn} />
      <Text
        accessibilityRole="link"
        onPress={() => router.push({ pathname: '/sign-in/forgot', params: { email: email.trim() } })}
        style={authText.link}>
        Forgot password?
      </Text>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  or: {
    marginTop: 4,
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.textFaint,
  },
});
