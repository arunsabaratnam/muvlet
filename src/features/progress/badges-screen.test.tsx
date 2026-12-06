import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import BadgesScreen from './badges-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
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

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 6, 18, 30));
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

test('shows all 18 badges as plates, in three groups', async () => {
  await render(<BadgesScreen />);

  expect(screen.getByText('Badges')).toBeOnTheScreen();
  expect(screen.getByText('6 of 18')).toBeOnTheScreen();
  for (const group of ['Workouts', 'Weeks', 'PRs and more']) {
    expect(screen.getByText(group)).toBeOnTheScreen();
  }
  expect(screen.getByLabelText('4 weeks running, earned Nov 23')).toBeOnTheScreen();
  expect(
    screen.getByLabelText('First comeback, After a missed week, not earned yet'),
  ).toBeOnTheScreen();
  // The plate's stamp is hidden from screen readers; the cell's label says it.
  expect(
    screen.getAllByText('WORKOUTS', { includeHiddenElements: true }).length,
  ).toBeGreaterThanOrEqual(5);
});

test('goes back to Progress', async () => {
  await render(<BadgesScreen />);

  await fireEvent.press(screen.getByText('Progress'));
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('badge names stop growing before they break mid-word at large text sizes', async () => {
  await render(<BadgesScreen />);

  expect(screen.getByText('25 workouts')).toHaveProp('maxFontSizeMultiplier', 1.4);
  expect(screen.getByText('18 of 25')).toHaveProp('maxFontSizeMultiplier', 1.4);
});

test('tapping an earned badge plays its moment; a locked one does nothing', async () => {
  await render(<BadgesScreen />);

  await fireEvent.press(screen.getByLabelText('4 weeks running, earned Nov 23'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/badge/[id]', params: { id: '4-weeks' } });

  await fireEvent.press(screen.getByLabelText('25 workouts, 18 of 25, not earned yet'));
  expect(router.push).toHaveBeenCalledTimes(1);
});
