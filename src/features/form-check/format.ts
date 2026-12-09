/** Numbers as Form check says them: hold times and rep counts. */

/** 42000 → '0:42'. */
export function formatTime(ms: number) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** 1 → '1 rep', 8 → '8 reps'. */
export const repsLabel = (n: number) => `${n} ${n === 1 ? 'rep' : 'reps'}`;
