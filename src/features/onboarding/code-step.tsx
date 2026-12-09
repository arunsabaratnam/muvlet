import { useLocalSearchParams } from 'expo-router';

import { CodeScreen } from '@/features/account/code-screen';

import { goOn } from './steps';

/** The emailed code after signing up with email, then on to Reminders. */
export function CodeStep() {
  const { email = '', consent } = useLocalSearchParams<{ email?: string; consent?: string }>();
  return <CodeScreen email={email} type="signup" consent={consent === '1'} onVerified={() => goOn('verify')} />;
}
