import { coachHref, readHref } from './links';

test('a read link says where it was opened from', () => {
  expect(readHref('protein', 'coach')).toEqual({
    pathname: '/today/read/[id]',
    params: { id: 'protein', from: 'coach' },
  });
});

test("a coach's page link names the coach", () => {
  expect(coachHref('luna')).toEqual({ pathname: '/today/coach/[coach]', params: { coach: 'luna' } });
});
