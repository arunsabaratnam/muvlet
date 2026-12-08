import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';

import { coachColors, colors, fonts } from '@/constants/theme';
import type { CodeType } from '@/lib/auth/types';
import { useBusy } from '@/lib/use-busy';

import { AuthFrame, authText } from './auth-frame';
import { useAuth, type Consent } from './auth-provider';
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
  /** Most callers leave moving on to the sign-in gate. */
  onVerified?(result: { consent: Consent }): void;
}) {
  const auth = useAuth();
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
        onVerified?.(result);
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
    <AuthFrame title="Check your email">
      <Text style={authText.body}>Enter the 8-digit code we sent to {email}. It works for 15 minutes.</Text>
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
        <Text accessibilityLiveRegion="polite" style={authText.error}>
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
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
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
