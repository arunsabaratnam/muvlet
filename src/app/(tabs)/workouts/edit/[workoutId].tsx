import { useLocalSearchParams } from 'expo-router';

import { EditWorkoutScreen } from '@/features/workouts/plan/edit-workout-screen';

export default function EditWorkout() {
  const { workoutId } = useLocalSearchParams<{ workoutId: string }>();
  return <EditWorkoutScreen workoutId={workoutId} />;
}
