import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { Button } from '@/components/ui';
import { coachColors } from '@/constants/theme';
import { TextButton } from '@/features/onboarding/controls';
import { useBusy } from '@/lib/use-busy';

import { AuthFrame, authText } from './auth-frame';
import { useAuth } from './auth-provider';
import { ERROR_TEXT } from './errors';
import { ConsentCheckbox } from './sign-in-options';

/**
 * Asked once, after a sign-in that hasn't recorded consent (an account made from Sign in, or an
 * older consent version; spec §12). "Not now" signs out: no consent, no backup, a guest again.
 */
export function ConsentScreen() {
  const auth = useAuth();
  const { busy, run } = useBusy();
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');

  const agree = () =>
    run(async () => {
      setError('');
      const result = await auth.giveConsent();
      if (result.ok) router.replace('/today');
      else setError(ERROR_TEXT[result.error]);
    });
  const decline = () =>
    run(async () => {
      await auth.signOut();
      router.replace('/today');
    });

  return (
    <AuthFrame title="Back up your details?">
      <Text style={authText.body}>
        Your account keeps a copy of your plan, details and food log, so they&apos;re safe and follow you to a new
        phone. Some of it is about your health, so we only store it with your OK.
      </Text>
      <ConsentCheckbox checked={consent} onChange={setConsent} />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={authText.error}>
          {error}
        </Text>
      ) : null}
      <Button title="Continue" color={coachColors.rex} disabled={!consent || busy} onPress={agree} />
      <TextButton title="Not now" onPress={decline} />
    </AuthFrame>
  );
}
