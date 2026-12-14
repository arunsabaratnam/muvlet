import { useLocalSearchParams } from 'expo-router';

import { ExerciseScreen } from '@/features/workouts/exercises/exercise-screen';

/** An exercise's page over the workout in progress. */
export default function WorkoutExercise() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExerciseScreen exerciseId={id} inWorkout />;
}
