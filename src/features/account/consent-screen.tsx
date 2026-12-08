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
 * older consent version; spec §12). It's the only screen open until it's answered (the gate), so
 * it has no Back. "Not now" signs out, back to Welcome: an account needs consent.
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
      if (!result.ok) setError(ERROR_TEXT[result.error]);
    });
  const decline = () =>
    run(async () => {
      await auth.signOut();
    });

  return (
    <AuthFrame title="Back up your details?" back={false}>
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
