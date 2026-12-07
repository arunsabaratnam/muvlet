import { addDays, weekdayOf } from '../log/dates';
import type { DayNutrients } from '../log/repo';
import type { Settings } from '../settings';

export type WeekDay = {
  day: string;
  /** "Tue", or "Today". */
  label: string;
  /** Calories or protein eaten; null when nothing was logged that day. */
  value: number | null;
  /** A past day with meals whose protein reached the target. */
  hit: boolean;
  isToday: boolean;
};

export type Week = {
  /** Calories, or protein in Just meals. */
  metric: 'calories' | 'protein';
  /** The metric's daily target, if there is one. */
  target: number | null;
  days: WeekDay[];
  /** Average over the past days with meals; today is still going, so it's left out. */
  average: number | null;
  /** Past days with meals that reached the protein target. */
  hits: number;
  /** Past days with meals. */
  logged: number;
};

/** The 7 days ending today, as Past meals draws them. */
export function lastWeek(
  rows: DayNutrients[],
  today: string,
  settings: Pick<Settings, 'showCalories' | 'targets'>,
): Week {
  const metric = settings.showCalories ? 'calories' : 'protein';
  const proteinTarget = settings.targets?.protein ?? null;
  const byDay = new Map(rows.map((row) => [row.day, row]));

  const days = [6, 5, 4, 3, 2, 1, 0].map((back): WeekDay => {
    const day = addDays(today, -back);
    const row = byDay.get(day);
    const isToday = back === 0;
    return {
      day,
      label: isToday ? 'Today' : weekdayOf(day),
      value: row ? row[metric] : null,
      // Rounded, as the protein figure reads everywhere else.
      hit: !isToday && !!row && proteinTarget !== null && Math.round(row.protein) >= proteinTarget,
      isToday,
    };
  });

  const past = days.filter((d) => !d.isToday && d.value !== null);
  return {
    metric,
    target: settings.targets?.[metric] ?? null,
    days,
    average: past.length ? past.reduce((sum, d) => sum + d.value!, 0) / past.length : null,
    hits: past.filter((d) => d.hit).length,
    logged: past.length,
  };
}

/** How tall a day's bar is, 0 to 1: the target line sits at 0.82, or the biggest day at 0.93. */
export function barShare(value: number, week: Week) {
  const biggest = Math.max(0, ...week.days.map((d) => d.value ?? 0));
  const top = week.target ? week.target / 0.82 : biggest / 0.93;
  if (!top) return 0;
  return Math.min(1, Math.max(0, value / top));
}
