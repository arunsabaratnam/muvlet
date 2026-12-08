import { Redirect } from 'expo-router';

import { useAuth } from '@/features/account/auth-provider';
import { useOptionalNutritionSettings } from '@/features/nutrition/settings-store';

/**
 * Where onboarding starts when the sign-in gate opens it: Reminders for someone who signed in on
 * Save your plan (their answers are on this phone), otherwise the first question. A returning
 * person on a new phone takes the quiz, with Save your plan skipped, until sync can restore it.
 */
export default function OnboardingEntry() {
  const auth = useAuth();
  const answers = useOptionalNutritionSettings()?.answers;
  const resume = auth.status === 'signedIn' && answers != null;
  return <Redirect href={resume ? '/onboarding/reminders' : '/onboarding/intro'} />;
}
