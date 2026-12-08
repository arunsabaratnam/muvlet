import { useIsFocused } from 'expo-router';

import { useOnboardingFinished } from '@/features/onboarding/finished';
import TodayScreen from '@/features/today/today-screen';

export default function Today() {
  // Straight after onboarding, Today opens on a new member's first day.
  const { justFinished } = useOnboardingFinished();
  return <TodayScreen focused={useIsFocused()} first={justFinished} />;
}
