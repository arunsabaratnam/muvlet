import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import CoachScreen from './coach-screen';
import { readHref } from './links';
import { ForYouProvider, type Day } from './store';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({ coach: 'axel' })),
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

afterEach(() => {
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({ coach: 'axel' });
});

const monday: Day = { date: '2026-12-07', state: 'to-come', first: false };

async function renderCoach() {
  await render(
    <ForYouProvider initial={{ day: monday, read: { 'first-session': '2026-12-06' } }}>
      <CoachScreen />
    </ForYouProvider>,
  );
}

test("a coach's reads in order: read, today's, and the rest", async () => {
  await renderCoach();

  expect(screen.getByText('Axel')).toBeOnTheScreen();
  expect(screen.getByText('Form and setup · 1 of 3 read')).toBeOnTheScreen();
  expect(screen.getByLabelText('Your first session, step by step, read')).toBeOnTheScreen();
  expect(screen.getByLabelText('Set up the bench the right way, today')).toBeOnTheScreen();
  expect(screen.getByLabelText('When your machine is taken')).toBeOnTheScreen();
  // A home read isn't listed for someone who trains at a gym.
  expect(screen.queryByText('Set up a corner to train at home')).not.toBeOnTheScreen();
});

test('any read opens, in any order', async () => {
  await renderCoach();

  await fireEvent.press(screen.getByLabelText('When your machine is taken'));
  expect(router.push).toHaveBeenCalledWith(readHref('machine-taken', 'coach'));
});

test("an unknown coach says so instead of breaking", async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ coach: 'nope' });
  await renderCoach();
  expect(screen.getByText("That coach isn't here.")).toBeOnTheScreen();
});
