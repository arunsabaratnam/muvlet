import type { SetKind } from '../domain/history';

/** A set in the workout being done now. Weights in kg; `enteredUnit` is how it was typed. */
export type LiveSet = {
  id: string;
  kind: SetKind;
  weightKg: number | null;
  enteredUnit: 'lb' | 'kg' | null;
  reps: number | null;
  durationSeconds: number | null;
  /** When it was ticked; null until then. */
  doneAt: string | null;
};

/** An exercise in the workout being done, with its targets and sets. */
export type LiveExercise = {
  exerciseId: string;
  restSeconds: number;
  repsMin: number;
  repsMax: number;
  sets: LiveSet[];
};

/** The workout in progress. Saved after every change, so closing the app loses nothing. */
export type LiveSession = {
  id: string;
  name: string;
  userWorkoutId: string | null;
  userProgramId: string | null;
  programId: string | null;
  startedAt: string;
  notes: string;
  exercises: LiveExercise[];
};
