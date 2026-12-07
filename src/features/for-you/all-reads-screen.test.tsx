import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';

import AllReadsScreen from './all-reads-screen';
import { readHref } from './links';
import { READ_IDS, READS } from './reads';
import { SavedReadsProvider, useSavedReads } from './saved';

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

/** A stand-in for the bookmark on a read. */
function SaveProtein() {
  const { toggle } = useSavedReads();
  return (
    <Pressable onPress={() => toggle('protein')}>
      <Text>Save protein</Text>
    </Pressable>
  );
}

async function renderAllReads() {
  await render(
    <SavedReadsProvider>
      <SaveProtein />
      <AllReadsScreen />
    </SavedReadsProvider>,
  );
}

test('lists every read under its coach', async () => {
  await renderAllReads();

  expect(screen.getByText('All reads')).toBeOnTheScreen();
  for (const coach of ['Rex', 'Axel', 'Luna', 'Sage']) {
    expect(screen.getByText(coach)).toBeOnTheScreen();
  }
  for (const id of READ_IDS) expect(screen.getByText(READS[id].title)).toBeOnTheScreen();
  expect(screen.getAllByText(/^\d min$/)).toHaveLength(READ_IDS.length);
  expect(screen.queryByText('Saved')).not.toBeOnTheScreen();
});

test('a saved read shows first, and goes when it is unsaved', async () => {
  await renderAllReads();

  await fireEvent.press(screen.getByText('Save protein'));
  expect(screen.getByText('Saved')).toBeOnTheScreen();
  expect(screen.getAllByText('Protein, in plain numbers')).toHaveLength(2);

  await fireEvent.press(screen.getByText('Save protein'));
  expect(screen.queryByText('Saved')).not.toBeOnTheScreen();
  expect(screen.getAllByText('Protein, in plain numbers')).toHaveLength(1);
});

test('opens a read and goes back to For you', async () => {
  await renderAllReads();

  await fireEvent.press(screen.getByLabelText('Sore or hurt? How to tell'));
  expect(router.push).toHaveBeenCalledWith(readHref('sore-or-hurt', 'all-reads'));

  await fireEvent.press(screen.getByText('For you'));
  expect(router.back).toHaveBeenCalledTimes(1);
});
