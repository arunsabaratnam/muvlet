import { router, useLocalSearchParams } from 'expo-router';

import { CodeScreen } from '@/features/account/code-screen';

import { goOn } from './steps';

/**
 * The emailed code after signing up with email, then on to Reminders. Signing up from Account
 * (an existing guest) goes back to Account instead of through onboarding again.
 */
export function CodeStep() {
  const { email = '', consent, from } = useLocalSearchParams<{ email?: string; consent?: string; from?: string }>();
  const done = from === 'account' ? () => router.dismissTo('/today/account') : () => goOn('verify');
  return <CodeScreen email={email} type="signup" consent={consent === '1'} onVerified={done} />;
}
