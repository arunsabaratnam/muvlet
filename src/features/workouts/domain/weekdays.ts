/*
 * Days of the week. The workout rules count Monday as 0, the way Today's week strip does;
 * onboarding's answers count Sunday as 0. Convert only here.
 */

/** A Sunday-first index (Sunday = 0) as Monday-first (Monday = 0). */
export function toMondayFirst(sundayFirst: number): number {
  return (sundayFirst + 6) % 7;
}

/** A Monday-first index back to Sunday-first, for saving into the onboarding answers. */
export function toSundayFirst(mondayFirst: number): number {
  return (mondayFirst + 1) % 7;
}

/** A date's Monday-first day of the week, in local time. */
export function mondayIndex(date: Date): number {
  return toMondayFirst(date.getDay());
}
