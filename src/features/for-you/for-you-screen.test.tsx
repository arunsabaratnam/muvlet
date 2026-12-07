import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import ForYouScreen from './for-you-screen';
import { allReadsHref, readHref } from './links';
import { READS, readingMinutes } from './reads';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({})),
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
  jest.mocked(useLocalSearchParams).mockReturnValue({});
});

const minutes = (id: keyof typeof READS) => readingMinutes(READS[id]);

test('shows the read for now, two up next and All reads', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ picks: 'protein,rest-days,sore-or-hurt' });
  await render(<ForYouScreen />);

  expect(screen.getByText('For you')).toBeOnTheScreen();
  expect(screen.getByText('Protein, in plain numbers')).toBeOnTheScreen();
  expect(screen.getByText(`For dinner · ${minutes('protein')} min`)).toBeOnTheScreen();
  expect(screen.getByText('Up next')).toBeOnTheScreen();
  expect(screen.getByText('What rest days do for your muscles')).toBeOnTheScreen();
  expect(screen.getByText(`Rest day · ${minutes('rest-days')} min`)).toBeOnTheScreen();
  expect(screen.getByText('Sore or hurt? How to tell')).toBeOnTheScreen();
  expect(screen.getByText('All reads')).toBeOnTheScreen();
  // Nothing else competes for attention.
  expect(screen.queryByText('Add a little each week')).not.toBeOnTheScreen();
  expect(screen.queryByText('3 quick high-protein breakfasts')).not.toBeOnTheScreen();
});

test('falls back to the normal day without picks', async () => {
  await render(<ForYouScreen />);
  expect(screen.getByText('Add a little each week')).toBeOnTheScreen();
  // Up next only names the moment when it differs from the read for now.
  expect(screen.getAllByText(/Before your workout/)).toHaveLength(1);
  expect(screen.getAllByText(`${minutes('bench-setup')} min`)).toHaveLength(2);

  jest.mocked(useLocalSearchParams).mockReturnValue({ picks: 'garbage' });
  await render(<ForYouScreen />);
  expect(screen.getByText('Add a little each week')).toBeOnTheScreen();
});

test('opens a read, All reads, and goes back to Today', async () => {
  await render(<ForYouScreen />);

  await fireEvent.press(screen.getByLabelText('Add a little each week'));
  expect(router.push).toHaveBeenCalledWith(readHref('add-a-little', 'for-you'));

  await fireEvent.press(screen.getByLabelText('Set up the bench the right way'));
  expect(router.push).toHaveBeenCalledWith(readHref('bench-setup', 'for-you'));

  await fireEvent.press(screen.getByText('All reads'));
  expect(router.push).toHaveBeenCalledWith(allReadsHref);

  await fireEvent.press(screen.getByText('Today'));
  expect(router.back).toHaveBeenCalledTimes(1);
});
