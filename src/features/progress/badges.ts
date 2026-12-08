import { dayKey, shortDate } from './history';
import type { Metal } from './plates';

/*
 * The 18 badges, each drawn as a weight plate stamped with a number and a unit, like "25
 * WORKOUTS". They aren't worked out yet: badges need saved history, so which are earned, and
 * how close the rest are, is sample data for now.
 */

export type Badge = {
  id: string;
  /** Stamped above the hole, e.g. "25". */
  mark: string;
  /** Stamped below the hole, e.g. "WORKOUTS". */
  unit: string;
  name: string;
  metal: Metal;
  group: 'Workouts' | 'Weeks' | 'PRs and more';
  /** Set once earned: how many days ago. */
  earnedDaysAgo?: number;
  /** For a badge that counts up. */
  progress?: { done: number; total: number };
  /** How to earn one that doesn't count up. */
  hint?: string;
  /** One sentence for the moment it's earned. */
  line: string;
};

export const BADGES: Badge[] = [
  {
    id: 'first-workout',
    mark: '1',
    unit: 'WORKOUT',
    name: 'First workout',
    metal: 'bronze',
    group: 'Workouts',
    earnedDaysAgo: 34,
    line: 'You finished your first workout.',
  },
  {
    id: '5-workouts',
    mark: '5',
    unit: 'WORKOUTS',
    name: '5 workouts',
    metal: 'bronze',
    group: 'Workouts',
    earnedDaysAgo: 27,
    line: 'Five workouts done.',
  },
  {
    id: '10-workouts',
    mark: '10',
    unit: 'WORKOUTS',
    name: '10 workouts',
    metal: 'steel',
    group: 'Workouts',
    earnedDaysAgo: 23,
    line: 'Ten workouts done.',
  },
  {
    id: '25-workouts',
    mark: '25',
    unit: 'WORKOUTS',
    name: '25 workouts',
    metal: 'steel',
    group: 'Workouts',
    progress: { done: 18, total: 25 },
    line: 'Twenty-five workouts done.',
  },
  {
    id: '50-workouts',
    mark: '50',
    unit: 'WORKOUTS',
    name: '50 workouts',
    metal: 'gold',
    group: 'Workouts',
    progress: { done: 18, total: 50 },
    line: 'Fifty workouts done.',
  },
  {
    id: '100-workouts',
    mark: '100',
    unit: 'WORKOUTS',
    name: '100 workouts',
    metal: 'gold',
    group: 'Workouts',
    progress: { done: 18, total: 100 },
    line: 'A hundred workouts done.',
  },
  {
    id: 'perfect-week',
    mark: '3/3',
    unit: 'WEEK',
    name: 'Perfect week',
    metal: 'steel',
    group: 'Weeks',
    earnedDaysAgo: 14,
    line: 'Every planned workout in a week.',
  },
  {
    id: '4-weeks',
    mark: '4',
    unit: 'WEEKS',
    name: '4 weeks running',
    metal: 'gold',
    group: 'Weeks',
    earnedDaysAgo: 13,
    line: 'Four weeks in a row on your plan.',
  },
  {
    id: '12-weeks',
    mark: '12',
    unit: 'WEEKS',
    name: '12 weeks running',
    metal: 'gold',
    group: 'Weeks',
    progress: { done: 5, total: 12 },
    line: 'Twelve weeks in a row on your plan.',
  },
  {
    id: '26-weeks',
    mark: '26',
    unit: 'WEEKS',
    name: '26 weeks running',
    metal: 'gold',
    group: 'Weeks',
    progress: { done: 5, total: 26 },
    line: 'Half a year in a row on your plan.',
  },
  {
    id: '52-weeks',
    mark: '52',
    unit: 'WEEKS',
    name: '52 weeks running',
    metal: 'gold',
    group: 'Weeks',
    progress: { done: 5, total: 52 },
    line: 'A whole year in a row on your plan.',
  },
  {
    id: 'first-comeback',
    mark: '1',
    unit: 'COMEBACK',
    name: 'First comeback',
    metal: 'bronze',
    group: 'Weeks',
    hint: 'After a missed week',
    line: 'You came back after a missed week.',
  },
  {
    id: 'first-pr',
    mark: '1',
    unit: 'PR',
    name: 'First PR',
    metal: 'iron',
    group: 'PRs and more',
    earnedDaysAgo: 20,
    line: 'You beat your best on a lift for the first time.',
  },
  {
    id: '5-prs',
    mark: '5',
    unit: 'PRS',
    name: '5 PRs',
    metal: 'iron',
    group: 'PRs and more',
    progress: { done: 3, total: 5 },
    line: 'Five times you beat your best.',
  },
  {
    id: '25-prs',
    mark: '25',
    unit: 'PRS',
    name: '25 PRs',
    metal: 'iron',
    group: 'PRs and more',
    progress: { done: 3, total: 25 },
    line: 'Twenty-five times you beat your best.',
  },
  {
    id: '10-stretches',
    mark: '10',
    unit: 'STRETCHES',
    name: '10 stretches',
    metal: 'bronze',
    group: 'PRs and more',
    progress: { done: 7, total: 10 },
    line: 'Ten stretches done.',
  },
  {
    id: '50-stretches',
    mark: '50',
    unit: 'STRETCHES',
    name: '50 stretches',
    metal: 'bronze',
    group: 'PRs and more',
    progress: { done: 7, total: 50 },
    line: 'Fifty stretches done.',
  },
  {
    id: 'full-week',
    mark: '4',
    unit: 'KINDS',
    name: 'Full week',
    metal: 'steel',
    group: 'PRs and more',
    hint: 'Push, pull, legs, stretch',
    line: 'Push, pull, legs and a stretch in one week.',
  },
];

export const BADGE_GROUPS: Badge['group'][] = ['Workouts', 'Weeks', 'PRs and more'];

export function isEarned(badge: Badge) {
  return badge.earnedDaysAgo !== undefined;
}

/** The two badges earned most recently, then the ones closest to earning, three in all. */
export function cardBadges(badges: Badge[]) {
  const newest = badges
    .filter(isEarned)
    .sort((a, b) => (a.earnedDaysAgo ?? 0) - (b.earnedDaysAgo ?? 0))
    .slice(0, 2);
  const share = (badge: Badge) => (badge.progress ? badge.progress.done / badge.progress.total : 0);
  const next = badges.filter((badge) => !isEarned(badge)).sort((a, b) => share(b) - share(a));
  return [...newest, ...next].slice(0, 3);
}

/** "Nov 23" once earned, "18 of 25" while counting up, otherwise how to earn it. */
export function badgeSub(badge: Badge, now: Date) {
  if (badge.earnedDaysAgo !== undefined) {
    const earned = new Date(now.getFullYear(), now.getMonth(), now.getDate() - badge.earnedDaysAgo);
    return shortDate(dayKey(earned));
  }
  if (badge.progress) return `${badge.progress.done} of ${badge.progress.total}`;
  return badge.hint ?? '';
}

/** What a screen reader says for a badge. */
export function badgeLabel(badge: Badge, now: Date) {
  const sub = badgeSub(badge, now);
  return isEarned(badge) ? `${badge.name}, earned ${sub}` : `${badge.name}, ${sub}, not earned yet`;
}
