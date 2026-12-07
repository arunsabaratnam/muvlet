import type { Href } from 'expo-router';

import { DEFAULT_PICKS } from './pick';
import { isReadId, type ReadId } from './reads';

/** Where a read was opened from, so its back link says where it goes. */
export type ReadFrom = 'today' | 'for-you' | 'all-reads';

export function forYouHref(picks: ReadId[]): Href {
  return { pathname: '/today/for-you', params: { picks: picks.join(',') } };
}

export const allReadsHref: Href = '/today/all-reads';

export function readHref(id: ReadId, from: ReadFrom): Href {
  return { pathname: '/today/read/[id]', params: { id, from } };
}

export function askHref(id: ReadId): Href {
  return { pathname: '/today/ask/[id]', params: { id } };
}

/** The picks a For you link carries, or the normal day's when they're missing or broken. */
export function parsePicks(value: string | undefined): ReadId[] {
  const picks = (value ?? '').split(',').filter(isReadId);
  return picks.length >= 3 ? picks : [...DEFAULT_PICKS];
}
