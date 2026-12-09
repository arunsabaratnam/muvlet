import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { coachColors, colors, fonts } from '@/constants/theme';
import { AppleIcon, GoogleIcon, MailIcon } from '@/features/onboarding/icons';
import type { Provider } from '@/lib/auth/types';
import { useBusy } from '@/lib/use-busy';

import { useAuth, type Consent, type SignInResult } from './auth-provider';
import { ERROR_TEXT } from './errors';

/**
 * The sign-in buttons a phone offers (sign-in-required design): Apple, then Google, on iPhone, as
 * Apple's rule 4.8 asks once Google is there; Google on Android, where Apple would need a web flow.
 */
export function providersFor(os: string): Provider[] {
  return os === 'ios' ? ['apple', 'google'] : ['google'];
}

/**
 * This phone's sign-in buttons, and email. There's no consent box: continuing is agreeing to the
 * Terms of Use and Privacy Policy, whose fine print sits beside these buttons, and with
 * `recordsConsent` (Save your plan) Apple and Google record that agreement as they sign in. There's
 * no "Later": an account is required. Without `onEmail` there's no email button (Sign in has its
 * own email and password fields).
 */
export function SignInOptions({
  recordsConsent = false,
  onSignedIn,
  onEmail,
  os = Platform.OS,
}: {
  recordsConsent?: boolean;
  onSignedIn?(result: { consent: Consent }): void;
  onEmail?: () => void;
  /** Which phone, for which buttons; tests pass one. */
  os?: string;
}) {
  const auth = useAuth();
  // One sign-in at a time: a quick second tap mustn't open Apple's or Google's sheet twice.
  const { busy, run } = useBusy();
  const [error, setError] = useState('');

  function signIn(start: (opts: { consent: boolean }) => Promise<SignInResult>) {
    return run(async () => {
      setError('');
      const result = await start({ consent: recordsConsent });
      if (result.ok) onSignedIn?.({ consent: result.consent });
      // Closing Apple's or Google's sheet isn't an error, so it says nothing.
      else setError(ERROR_TEXT[result.error]);
    });
  }

  return (
    <View style={styles.options}>
      {providersFor(os).map((provider) =>
        provider === 'apple' ? (
          <Button
            key="apple"
            title="Continue with Apple"
            variant="secondary"
            icon={<AppleIcon color={colors.text} />}
            disabled={busy}
            onPress={() => signIn(auth.signInWithApple)}
          />
        ) : (
          <Button
            key="google"
            title="Continue with Google"
            variant="secondary"
            icon={<GoogleIcon />}
            disabled={busy}
            onPress={() => signIn(auth.signInWithGoogle)}
          />
        ),
      )}
      {onEmail ? (
        <Button
          title="Continue with email"
          variant="secondary"
          color={coachColors.rex}
          icon={<MailIcon color={coachColors.rex.ink} />}
          disabled={busy}
          onPress={onEmail}
        />
      ) : null}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: 12,
  },
  error: {
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 13.5,
    color: colors.danger,
  },
});
