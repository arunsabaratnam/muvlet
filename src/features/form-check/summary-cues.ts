import type { Cue, MoveProfile } from './moves/types';
import type { SetResult } from './store';

/** A cue that came up, with the number of reps it came up on. */
export type SeenCue = { cue: Cue; reps: number };

export type Findings = {
  /** Cues that came up, most often first. */
  seen: SeenCue[];
  /** A watched cue that never came up, if there is one. */
  clean?: Cue;
};

/** What a set showed: the cues that came up and one that stayed clear. Muted cues are left out. */
export function findings(move: MoveProfile, result: SetResult, muted: string[]): Findings {
  // A corrected count lowers how many reps count; a hold's records all do.
  const records = result.goal.type === 'hold' ? result.records : result.records.slice(0, result.reps);
  const shown = move.cues.filter(cue => !muted.includes(cue.id));
  const seen = shown
    .map(cue => ({ cue, reps: records.filter(r => r.cues.includes(cue.id)).length }))
    .filter(({ reps }) => reps > 0)
    .sort((a, b) => b.reps - a.reps);
  const clean = shown.find(cue => !cue.safety && !seen.some(s => s.cue.id === cue.id));
  return { seen, clean };
}

/** 1 → '1 rep', 8 → '8 reps'. */
export const repsLabel = (n: number) => `${n} ${n === 1 ? 'rep' : 'reps'}`;
