import { parsePicks, readHref } from './links';
import { DEFAULT_PICKS } from './pick';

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
