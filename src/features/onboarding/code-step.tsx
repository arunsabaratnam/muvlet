import { useLocalSearchParams } from 'expo-router';

import { CodeScreen } from '@/features/account/code-screen';

/** The emailed code after signing up with email. Once it signs the person in, Reminders opens. */
export function CodeStep() {
  const { email = '', consent } = useLocalSearchParams<{ email?: string; consent?: string }>();
  return <CodeScreen email={email} type="signup" consent={consent === '1'} />;
}
