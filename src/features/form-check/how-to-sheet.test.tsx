import { fireEvent, render, screen } from '@testing-library/react-native';
import 'react-native-gesture-handler/jestSetup';

import { uncappedText } from '@/features/nutrition/test-utils';

import { HowToSheet } from './how-to-sheet';
import { moveById } from './moves/profiles';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const curl = moveById('bicep-curl')!;

test('shows the three stills and the watched cues', async () => {
  await render(<HowToSheet move={curl} onClose={() => {}} />);
  expect(screen.getByText('Axel · How to do it')).toBeOnTheScreen();
  expect(screen.getByText('Bicep curl')).toBeOnTheScreen();
  expect(screen.getByText('Seen from the side')).toBeOnTheScreen();
  for (const caption of curl.keyCaptions) expect(screen.getByText(caption)).toBeOnTheScreen();
  expect(screen.getByText('What Axel watches for')).toBeOnTheScreen();
  for (const cue of curl.cues.filter((c) => !c.safety)) expect(screen.getByText(cue.text)).toBeOnTheScreen();
  expect(uncappedText()).toEqual([]);
});

test('a side-on move says it is seen from the side', async () => {
  await render(<HowToSheet move={moveById('seated-shoulder-press')!} onClose={() => {}} />);
  expect(screen.getByText('Seen from the side')).toBeOnTheScreen();
});

test('the demo can be paused', async () => {
  await render(<HowToSheet move={curl} onClose={() => {}} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Pause the demo' }));
  expect(screen.getByRole('button', { name: 'Play the demo' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Play the demo' }));
  expect(screen.getByRole('button', { name: 'Pause the demo' })).toBeOnTheScreen();
});

test('Got it closes', async () => {
  const onClose = jest.fn();
  await render(<HowToSheet move={curl} onClose={onClose} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('draws nothing without a move', async () => {
  await render(<HowToSheet move={null} onClose={() => {}} />);
  expect(screen.queryByText('Axel · How to do it')).toBeNull();
});
