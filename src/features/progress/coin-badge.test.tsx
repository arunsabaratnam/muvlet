import { render, screen } from '@testing-library/react-native';

import { BADGES, type Badge } from './badges';
import { CoinBadge } from './coin-badge';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => false,
}));

const fourWeeks = BADGES.find((badge) => badge.id === '4-weeks') as Badge;

test('with motion on, the coin brings its sparkle and a burst of six stars', async () => {
  await render(<CoinBadge badge={fourWeeks} />);

  expect(screen.getByTestId('coin-ping')).toBeOnTheScreen();
  expect(screen.getAllByTestId('coin-star')).toHaveLength(6);
});
