/** Today's protein tile: what's left of the target, what was eaten with no target, or unknown. */
export type TileProtein = { left: number; share: number } | { eaten: number } | null;

/** The tile from protein eaten today and the day's protein target, if there is one. */
export function proteinTile(eaten: number, target: number | null): TileProtein {
  if (target === null) return { eaten: Math.round(eaten) };
  return { left: Math.max(0, Math.round(target - eaten)), share: Math.min(1, eaten / target) };
}
