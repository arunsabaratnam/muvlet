import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import BadgeMomentScreen from './badge-moment-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const openFor = (id: string) => jest.mocked(useLocalSearchParams).mockReturnValue({ id });

afterEach(() => {
  jest.clearAllMocks();
});

test('opened straight from a link, a bad id goes to all badges instead of nowhere', async () => {
  jest.mocked(router.canGoBack).mockReturnValueOnce(false);
  openFor('nope');
  await render(<BadgeMomentScreen />);

  expect(router.back).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/progress/badges');
});

test('with reduced motion, shows the earned badge, its name and its line at once', async () => {
  openFor('4-weeks');
  await render(<BadgeMomentScreen />);

  expect(screen.getByText('NEW BADGE')).toBeOnTheScreen();
  expect(screen.getByText('4 weeks running')).toBeOnTheScreen();
  expect(screen.getByText('Four weeks in a row on your plan.')).toBeOnTheScreen();
  expect(screen.getByLabelText('The 4 weeks running badge, in gold')).toBeOnTheScreen();
  expect(screen.queryByTestId('coin-ping')).not.toBeOnTheScreen();
  expect(screen.queryAllByTestId('coin-star')).toHaveLength(0);

  await fireEvent.press(screen.getByText('Continue'));
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('never celebrates a badge that does not exist', async () => {
  openFor('nope');
  await render(<BadgeMomentScreen />);

  expect(router.back).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('NEW BADGE')).not.toBeOnTheScreen();
});

test('never celebrates a badge that is not earned yet', async () => {
  openFor('25-workouts');
  await render(<BadgeMomentScreen />);

  expect(router.back).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('NEW BADGE')).not.toBeOnTheScreen();
});
