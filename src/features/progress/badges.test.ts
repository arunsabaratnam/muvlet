import { BADGES, badgeLabel, badgeSub, cardBadges, isEarned, type Badge } from './badges';

const now = new Date(2026, 11, 6, 18, 0);
const byId = (id: string) => BADGES.find((badge) => badge.id === id) as Badge;

test('there are 18 badges and 6 are earned so far', () => {
  expect(BADGES).toHaveLength(18);
  expect(BADGES.filter(isEarned)).toHaveLength(6);
});

test('the card shows the two newest badges and the next one to earn', () => {
  expect(cardBadges(BADGES).map((badge) => badge.id)).toEqual([
    '4-weeks',
    'perfect-week',
    '25-workouts',
  ]);
});

test('with nothing earned, the card shows the three closest to earning', () => {
  const none = BADGES.map(({ earnedDaysAgo, ...badge }) => badge);
  expect(cardBadges(none).map((badge) => badge.id)).toEqual([
    '25-workouts',
    '10-stretches',
    '5-prs',
  ]);
});

test('a badge says when it was earned, how close it is, or how to earn it', () => {
  expect(badgeSub(byId('4-weeks'), now)).toBe('Nov 23');
  expect(badgeSub(byId('25-workouts'), now)).toBe('18 of 25');
  expect(badgeSub(byId('first-comeback'), now)).toBe('After a missed week');
  expect(badgeLabel(byId('4-weeks'), now)).toBe('4 weeks running, earned Nov 23');
  expect(badgeLabel(byId('25-workouts'), now)).toBe('25 workouts, 18 of 25, not earned yet');
});
