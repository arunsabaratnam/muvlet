import { useLocalSearchParams } from 'expo-router';

import { moveById } from './moves/profiles';
import type { Goal, MoveProfile } from './moves/types';
import type { Side } from './tracking';

/** The move a Form check page was opened for, or undefined when the link names none we know. */
export function useRouteMove(): MoveProfile | undefined {
  const { move } = useLocalSearchParams<{ move?: string }>();
  return move ? moveById(move) : undefined;
}

/** A goal from the route, or the profile's when it is missing or not a whole number in range. */
export function goalOf(move: MoveProfile, param?: string): Goal {
  const n = Number(param);
  const ok = param !== undefined && Number.isInteger(n) && n >= move.goalMin && n <= move.goalMax;
  if (move.goal.type === 'hold') return { type: 'hold', seconds: ok ? n : move.goal.seconds };
  return { type: 'reps', reps: ok ? n : move.goal.reps };
}

/** A side from the route, or undefined when it names neither. */
export const sideOf = (param?: string): Side | undefined => (param === 'left' || param === 'right' ? param : undefined);
