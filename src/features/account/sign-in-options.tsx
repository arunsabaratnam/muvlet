import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { coachColors, colors, fonts } from '@/constants/theme';
import { AppleIcon, GoogleIcon, MailIcon, TickIcon } from '@/features/onboarding/icons';
import type { Provider } from '@/lib/auth/types';
import { useBusy } from '@/lib/use-busy';

import { useAuth, type Consent, type SignInResult } from './auth-provider';
import { ERROR_TEXT } from './errors';

/** Apple's own button colours (its guidelines ask for black or white). */
export const APPLE = { ink: '#111111', shade: '#000000' };

/** The express consent spec §12 and §13 ask for, worded exactly. */
export const CONSENT_TEXT =
  'Back up my health and fitness details (age, weight, food log) to my muvlet account';

/**
 * The sign-in buttons a phone offers (sign-in-required design): Apple, then Google, on iPhone, as
 * Apple's rule 4.8 asks once Google is there; Google on Android, where Apple would need a web flow.
 */
export function providersFor(os: string): Provider[] {
  return os === 'ios' ? ['apple', 'google'] : ['google'];
}

/**
 * This phone's sign-in buttons, and email. With `consentRequired`, they wait for the unticked consent
 * box, and Apple and Google record the consent as they sign in. There's no "Later": an account is
 * required (sign-in-required design). Without `onEmail` there's no email button (Sign in has its
 * own email and password fields).
 */
export function SignInOptions({
  consentRequired,
  onSignedIn,
  onEmail,
  os = Platform.OS,
}: {
  consentRequired: boolean;
  onSignedIn?(result: { consent: Consent }): void;
  onEmail?: () => void;
  /** Which phone, for which buttons; tests pass one. */
  os?: string;
}) {
  const auth = useAuth();
  const [consent, setConsent] = useState(false);
  // One sign-in at a time: a quick second tap mustn't open Apple's or Google's sheet twice.
  const { busy, run } = useBusy();
  const [error, setError] = useState('');
  const ready = !consentRequired || consent;

  function signIn(start: (opts: { consent: boolean }) => Promise<SignInResult>) {
    return run(async () => {
      setError('');
      const result = await start({ consent: consentRequired && consent });
      if (result.ok) onSignedIn?.({ consent: result.consent });
      // Closing Apple's or Google's sheet isn't an error, so it says nothing.
      else setError(ERROR_TEXT[result.error]);
    });
  }

  return (
    <View style={styles.options}>
      {consentRequired ? <ConsentCheckbox checked={consent} onChange={setConsent} /> : null}
      {providersFor(os).map((provider) =>
        provider === 'apple' ? (
          <Button
            key="apple"
            title="Continue with Apple"
            color={APPLE}
            icon={<AppleIcon color={colors.onPrimary} />}
            disabled={!ready || busy}
            onPress={() => signIn(auth.signInWithApple)}
          />
        ) : (
          <Button
            key="google"
            title="Continue with Google"
            variant="secondary"
            icon={<GoogleIcon />}
            disabled={!ready || busy}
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
          disabled={!ready || busy}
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

/** The unticked consent box, with the Privacy Policy a tap away (spec §12, §13). */
export function ConsentCheckbox({ checked, onChange }: { checked: boolean; onChange(checked: boolean): void }) {
  return (
    <View style={styles.consent}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={CONSENT_TEXT}
        accessibilityState={{ checked }}
        onPress={() => onChange(!checked)}
        style={styles.check}>
        <View style={[styles.box, checked && styles.boxOn]}>
          {checked ? <TickIcon color={colors.onPrimary} size={14} /> : null}
        </View>
        <Text style={styles.checkLabel}>{CONSENT_TEXT}</Text>
      </Pressable>
      <Text accessibilityRole="link" onPress={() => router.push('/privacy')} style={styles.link} suppressHighlighting>
        Privacy Policy
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: 12,
  },
  consent: {
    gap: 4,
    marginBottom: 2,
  },
  check: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  box: {
    width: 22,
    height: 22,
    marginTop: 1,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: {
    borderColor: coachColors.rex.ink,
    backgroundColor: coachColors.rex.ink,
  },
  checkLabel: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13.5,
    color: colors.textMuted,
  },
  link: {
    alignSelf: 'flex-start',
    marginLeft: 32,
    paddingVertical: 4,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13.5,
    color: coachColors.rex.ink,
  },
  error: {
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 13.5,
    color: colors.danger,
  },
});
