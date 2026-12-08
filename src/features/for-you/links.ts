import type { Href } from 'expo-router';

import type { CoachName } from '@/features/welcome/coach';

import type { ReadId } from './reads';

/** Where a read was opened from, so its back link says where it goes. */
export type ReadFrom = 'today' | 'for-you' | 'coach' | 'saved';

export function forYouHref(): Href {
  return '/today/for-you';
}

export function coachHref(coach: CoachName): Href {
  return { pathname: '/today/coach/[coach]', params: { coach } };
}

export const savedHref: Href = '/today/saved';

export function readHref(id: ReadId, from: ReadFrom): Href {
  return { pathname: '/today/read/[id]', params: { id, from } };
}

export function askHref(id: ReadId): Href {
  return { pathname: '/today/ask/[id]', params: { id } };
}
