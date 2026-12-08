import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { coachColors, colors, fonts } from '@/constants/theme';
import { BackIcon } from '@/features/onboarding/icons';
import type { CodeType } from '@/lib/auth/types';
import { useBusy } from '@/lib/use-busy';

import { useAuth } from './auth-provider';
import { ERROR_TEXT } from './errors';

/** Codes are 8 digits (spec D5). */
const CODE_LENGTH = 8;
/** The dev project sends one email a minute to an address, so asking sooner would fail. */
const RESEND_AFTER_SECONDS = 60;

/** The code's digits from whatever was typed, pasted or autofilled ("1234 5678", "1234-5678"). */
export function digitsOf(text: string) {
  return text.replace(/\D/g, '').slice(0, CODE_LENGTH);
}

/** The current time, ticking each second while mounted. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  return now;
}

/**
 * The 8-digit code from an email: to confirm a new account (`signup`) or to reset a forgotten
 * password (`recovery`). It checks itself as soon as all 8 digits are in. A new code can be sent
 * once a minute. `consent` records the consent given before signing up.
 */
export function CodeScreen({
  email,
  type,
  consent = false,
  onVerified,
}: {
  email: string;
  type: CodeType;
  consent?: boolean;
  onVerified(): void;
}) {
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const { busy, run } = useBusy();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  // A code was sent just before this screen opened, so the first new one waits too.
  const [resendAt, setResendAt] = useState(() => Date.now() + RESEND_AFTER_SECONDS * 1000);
  const secondsLeft = Math.max(0, Math.ceil((resendAt - useNow()) / 1000));

  function verify(digits: string) {
    return run(async () => {
      const result = await auth.verifyCode(email, digits, type, { consent });
      if (result.ok) {
        onVerified();
      } else {
        setCode('');
        setError(ERROR_TEXT[result.error]);
      }
    });
  }

  function change(text: string) {
    const digits = digitsOf(text);
    setCode(digits);
    setError('');
    if (digits.length === CODE_LENGTH) verify(digits);
  }

  function sendAgain() {
    return run(async () => {
      setError('');
      const result = await auth.sendCode(email, type);
      if (result.ok) setResendAt(Date.now() + RESEND_AFTER_SECONDS * 1000);
      else setError(ERROR_TEXT[result.error]);
    });
  }

  const waiting = secondsLeft > 0;
  const resendLabel = waiting
    ? `Send a new code in ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`
    : 'Send a new code';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 28 }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={12}
        onPress={() => router.back()}
        style={styles.back}>
        <BackIcon color={colors.textMuted} size={26} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>
        Check your email
      </Text>
      <Text style={styles.body}>
        Enter the 8-digit code we sent to {email}. It works for 15 minutes.
      </Text>
      <TextInput
        accessibilityLabel="8-digit code"
        value={code}
        onChangeText={change}
        editable={!busy}
        autoFocus
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        placeholder="12345678"
        placeholderTextColor={colors.textFaint}
        style={styles.input}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={resendLabel}
        accessibilityState={{ disabled: waiting || busy }}
        disabled={waiting || busy}
        onPress={sendAgain}
        style={styles.resend}>
        <Text style={[styles.resendLabel, (waiting || busy) && styles.resendWaiting]}>{resendLabel}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    gap: 14,
    paddingHorizontal: 22,
  },
  back: {
    alignSelf: 'flex-start',
    marginLeft: -6,
    paddingVertical: 11,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 30,
    letterSpacing: -0.6,
    color: colors.text,
  },
  body: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15.5,
    color: colors.textMuted,
  },
  input: {
    marginTop: 6,
    padding: 14,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: coachColors.rex.ink,
    backgroundColor: colors.surface,
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    letterSpacing: 6,
    textAlign: 'center',
    color: colors.text,
  },
  error: {
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 13.5,
    color: colors.danger,
  },
  resend: {
    alignSelf: 'center',
    paddingVertical: 12,
  },
  resendLabel: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: coachColors.rex.ink,
  },
  resendWaiting: {
    color: colors.textFaint,
  },
});
