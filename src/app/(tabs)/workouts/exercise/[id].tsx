import { useLocalSearchParams } from 'expo-router';

import { ExerciseScreen } from '@/features/workouts/exercises/exercise-screen';

export default function Exercise() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExerciseScreen exerciseId={id} />;
}
