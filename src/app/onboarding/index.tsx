import { Redirect } from 'expo-router';

import { useAuth } from '@/features/account/auth-provider';
import { useOnboardingFinished } from '@/features/onboarding/finished';

/**
 * Where onboarding starts, and where people land when every step under them closes: Reminders for
 * someone signed in who accepted a plan on this phone, otherwise the first question (answers
 * already given are kept). A returning person on a new phone takes the quiz, with Save your plan
 * closed to them, until sync can restore it.
 */
export default function OnboardingEntry() {
  const auth = useAuth();
  const { reachedPlan } = useOnboardingFinished();
  const resume = auth.status === 'signedIn' && reachedPlan;
  return <Redirect href={resume ? '/onboarding/reminders' : '/onboarding/intro'} />;
}
