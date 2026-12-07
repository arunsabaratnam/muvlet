import { act, renderHook } from '@testing-library/react-native';

import { parsePicks, readHref } from './links';
import { DEFAULT_PICKS } from './pick';
import { SavedReadsProvider, useSavedReads } from './saved';

test('saving a read, then another, then unsaving the first', async () => {
  const { result } = await renderHook(() => useSavedReads(), { wrapper: SavedReadsProvider });
  expect(result.current.saved).toEqual([]);

  await act(async () => result.current.toggle('protein'));
  await act(async () => result.current.toggle('bench-setup'));
  // Newest first.
  expect(result.current.saved).toEqual(['bench-setup', 'protein']);
  expect(result.current.isSaved('protein')).toBe(true);

  await act(async () => result.current.toggle('protein'));
  expect(result.current.saved).toEqual(['bench-setup']);
  expect(result.current.isSaved('protein')).toBe(false);
});

test('picks from a link keep their order, and bad ones fall back to the normal day', () => {
  expect(parsePicks('protein,rest-days,sore-or-hurt')).toEqual([
    'protein',
    'rest-days',
    'sore-or-hurt',
  ]);
  expect(parsePicks(undefined)).toEqual(DEFAULT_PICKS);
  expect(parsePicks('nope')).toEqual(DEFAULT_PICKS);
  expect(parsePicks('protein,nope')).toEqual(DEFAULT_PICKS);
});

test('a read link says where it was opened from', () => {
  expect(readHref('protein', 'all-reads')).toEqual({
    pathname: '/today/read/[id]',
    params: { id: 'protein', from: 'all-reads' },
  });
});
