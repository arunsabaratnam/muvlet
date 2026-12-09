import { useLocalSearchParams } from 'expo-router';

import { moveById } from './moves/profiles';
import type { MoveProfile } from './moves/types';

/** The move a Form check page was opened for, or undefined when the link names none we know. */
export function useRouteMove(): MoveProfile | undefined {
  const { move } = useLocalSearchParams<{ move?: string }>();
  return move ? moveById(move) : undefined;
}
