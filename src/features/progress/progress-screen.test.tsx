import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import ProgressScreen from './progress-screen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 6, 18, 30));
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

test('shows the level, the bar and your XP', async () => {
  await render(<ProgressScreen />);

  expect(screen.getByText('Gym Rookie')).toBeOnTheScreen();
  expect(screen.getByText('2,080')).toBeOnTheScreen();
  expect(screen.getByText('XP')).toBeOnTheScreen();
  expect(screen.getByText('of 2,200')).toBeOnTheScreen();
  expect(screen.getByLabelText('A barbell with 3 plates a side')).toBeOnTheScreen();
});

test('shows 16 weeks coloured by what you trained, with a key and no counts', async () => {
  await render(<ProgressScreen />);

  expect(screen.getByText('Last 16 weeks')).toBeOnTheScreen();
  expect(
    screen.getByLabelText(/^Last 16 weeks: \d+ push, \d+ pull, \d+ legs and \d+ stretch/),
  ).toBeOnTheScreen();
  for (const name of ['Push', 'Pull', 'Legs', 'Stretch']) {
    expect(screen.getByText(name)).toBeOnTheScreen();
  }
  expect(screen.queryByText(/weeks in a row/)).not.toBeOnTheScreen();
});

test('lists your newest PRs plainly and opens your workouts', async () => {
  await render(<ProgressScreen />);

  expect(screen.getByText('Goblet squat')).toBeOnTheScreen();
  expect(screen.getByText('30 lb × 12')).toBeOnTheScreen();
  expect(screen.queryByText('+2 reps')).not.toBeOnTheScreen();

  await fireEvent.press(screen.getByLabelText('PRs. Open all your workouts and PRs'));
  expect(router.push).toHaveBeenCalledWith('/progress/history');
});

test('shows the newest badges and the next one, and opens them all', async () => {
  await render(<ProgressScreen />);

  expect(screen.getByText('6 of 18')).toBeOnTheScreen();
  for (const name of ['4 weeks running', 'Perfect week', '25 workouts']) {
    expect(screen.getByText(name)).toBeOnTheScreen();
  }
  expect(screen.queryByText('First comeback')).not.toBeOnTheScreen();

  await fireEvent.press(screen.getByLabelText('Badges, 6 of 18. Open all badges'));
  expect(router.push).toHaveBeenCalledWith('/progress/badges');
});
