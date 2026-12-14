import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { dayKey } from '@/features/for-you/pick';

import type { Slot } from './types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The local day `date` falls on, as YYYY-MM-DD. */
export function today(date = new Date()) {
  return dayKey(date);
}

/** Noon on a day, so adding days never trips over a clock change. */
export function noonOf(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(day: string, n: number) {
  const date = noonOf(day);
  date.setDate(date.getDate() + n);
  return dayKey(date);
}

/** Minutes after midnight when late-night eating stops being a snack: 5 am. */
export const LATE_NIGHT_ENDS = 5 * 60;

/** The meal a time of day usually is. */
export function slotFor(date: Date): Slot {
  const minutes = date.getHours() * 60 + date.getMinutes();
  // Food after midnight is a late snack, not breakfast.
  if (minutes < LATE_NIGHT_ENDS) return 'snack';
  if (minutes < 10 * 60 + 30) return 'breakfast';
  if (minutes < 14 * 60 + 30) return 'lunch';
  if (minutes < 17 * 60) return 'snack';
  if (minutes < 21 * 60) return 'dinner';
  return 'snack';
}

export const SLOT_LABELS: Record<Slot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

/** HH:MM, as stored. */
export function timeOf(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "15:30" as people read it on the list: "3:30". */
export function clockLabel(time: string) {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')}`;
}

/** "3:27 AM", "12:40 PM": a 24-hour "HH:MM" on the 12-hour clock with its half of the day. */
export function clockWithHalf(time: string) {
  return `${clockLabel(time)} ${Number(time.slice(0, 2)) < 12 ? 'AM' : 'PM'}`;
}

/** "Today, Dec 7", "Yesterday, Dec 6", or "Sat, Dec 5". */
export function dayLabel(day: string, current: string) {
  const date = noonOf(day);
  const short = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  if (day === current) return `Today, ${short}`;
  if (day === addDays(current, -1)) return `Yesterday, ${short}`;
  return `${WEEKDAYS[date.getDay()]}, ${short}`;
}

/** "Tue": the short weekday a day falls on. */
export function weekdayOf(day: string) {
  return WEEKDAYS[noonOf(day).getDay()];
}

/** An earlier day in a list: "Yesterday", "Sat, Dec 5", or "Fri, Dec 5, 2025" in another year. */
export function pastDayLabel(day: string, current: string) {
  if (day === addDays(current, -1)) return 'Yesterday';
  const date = noonOf(day);
  const label = `${WEEKDAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}`;
  return day.slice(0, 4) === current.slice(0, 4) ? label : `${label}, ${day.slice(0, 4)}`;
}

/** Today's date, kept right when the app comes back from the background or runs past midnight. */
export function useToday() {
  const [day, setDay] = useState(() => today());

  useEffect(() => {
    const refresh = () => setDay(today());
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(refresh, midnight.getTime() - now.getTime() + 1000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [day]);

  return day;
}
