import { useLocalSearchParams } from 'expo-router';

import { LibraryScreen } from '@/features/workouts/exercises/library-screen';

/** The library; `?pick=1` when a workout's "+ Add exercises" opened it to choose from. */
export default function Exercises() {
  const { pick } = useLocalSearchParams<{ pick?: string }>();
  return <LibraryScreen pick={pick === '1'} />;
}
