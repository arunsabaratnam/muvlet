import { useLocalSearchParams } from 'expo-router';

import { PlanScreen } from '@/features/workouts/plan/plan-screen';

export default function Plan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PlanScreen programId={id} />;
}
