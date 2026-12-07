import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { readHref } from './links';
import SavedScreen from './saved-screen';
import { ForYouProvider } from './store';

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

afterEach(() => {
  jest.clearAllMocks();
});

test('saved reads, newest first, open where they were', async () => {
  await render(
    <ForYouProvider initial={{ saved: ['sleep', 'protein'], read: { protein: '2026-12-01' } }}>
      <SavedScreen />
    </ForYouProvider>,
  );

  expect(screen.getByText('Saved')).toBeOnTheScreen();
  expect(screen.getByText('Sleep and your training')).toBeOnTheScreen();
  expect(screen.getByText('Protein, in plain numbers')).toBeOnTheScreen();
  // Read ones say so, the same as everywhere else.
  expect(screen.getByText(/^Sage · \d min · Read$/)).toBeOnTheScreen();
  expect(screen.getByText(/^Luna · \d min$/)).toBeOnTheScreen();

  await fireEvent.press(screen.getByLabelText('Protein, in plain numbers'));
  expect(router.push).toHaveBeenCalledWith(readHref('protein', 'saved'));
});

test('nothing saved yet', async () => {
  await render(
    <ForYouProvider>
      <SavedScreen />
    </ForYouProvider>,
  );
  expect(screen.getByText('Reads you save show up here.')).toBeOnTheScreen();
});
