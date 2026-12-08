import { fireEvent, render, screen } from '@testing-library/react-native';
import 'react-native-gesture-handler/jestSetup';
import { Alert, Linking } from 'react-native';

import { PhotoSourceSheet } from './photo-source-sheet';
import { pickPhoto } from './photos';

jest.mock('./photos', () => ({ pickPhoto: jest.fn() }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

const onPicked = jest.fn();

async function open() {
  await render(<PhotoSourceSheet visible title="Snap a meal" onPicked={onPicked} onClose={jest.fn()} />);
}

beforeEach(() => {
  jest.mocked(pickPhoto).mockReset();
  onPicked.mockReset();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => jest.mocked(Alert.alert).mockRestore());

test('a picked photo is handed back by name', async () => {
  jest.mocked(pickPhoto).mockResolvedValue({ status: 'picked', name: 'abc.jpg' });
  await open();
  await fireEvent.press(screen.getByText('Choose from photos'));
  expect(pickPhoto).toHaveBeenCalledWith('library');
  expect(onPicked).toHaveBeenCalledWith('abc.jpg');
});

test('a refused camera explains and offers Settings, and the library still works', async () => {
  jest.mocked(pickPhoto).mockResolvedValueOnce({ status: 'denied' });
  await open();
  await fireEvent.press(screen.getByText('Take a photo'));
  expect(Alert.alert).toHaveBeenCalledWith(
    'Camera access is off',
    expect.any(String),
    expect.arrayContaining([expect.objectContaining({ text: 'Open Settings' })]),
  );
  const settings = jest.mocked(Alert.alert).mock.calls[0][2]!.find((b) => b.text === 'Open Settings')!;
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  settings.onPress!();
  expect(openSettings).toHaveBeenCalled();
  expect(onPicked).not.toHaveBeenCalled();

  jest.mocked(pickPhoto).mockResolvedValueOnce({ status: 'picked', name: 'from-library.jpg' });
  await fireEvent.press(screen.getByText('Choose from photos'));
  expect(onPicked).toHaveBeenCalledWith('from-library.jpg');
});

test("no camera says so, and nothing is picked", async () => {
  jest.mocked(pickPhoto).mockResolvedValue({ status: 'unavailable' });
  await open();
  await fireEvent.press(screen.getByText('Take a photo'));
  expect(Alert.alert).toHaveBeenCalledWith("The camera isn't available", expect.any(String));
  expect(onPicked).not.toHaveBeenCalled();
});

test("a photo that couldn't be kept says so", async () => {
  jest.mocked(pickPhoto).mockResolvedValue({ status: 'failed' });
  await open();
  await fireEvent.press(screen.getByText('Choose from photos'));
  expect(Alert.alert).toHaveBeenCalledWith("Couldn't keep that photo", expect.any(String));
});

test('cancelling stays quiet', async () => {
  jest.mocked(pickPhoto).mockResolvedValue({ status: 'cancelled' });
  await open();
  await fireEvent.press(screen.getByText('Take a photo'));
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(onPicked).not.toHaveBeenCalled();
});
