import { render, screen } from '@testing-library/react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';

import MovePlaceholder from './move-placeholder';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => jest.requireActual('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-router', () => ({ Redirect: jest.fn(() => null), useLocalSearchParams: jest.fn() }));

test('an unknown move param redirects to the library', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ move: 'nope' });
  await render(<MovePlaceholder />);
  expect(Redirect).toHaveBeenCalledWith({ href: '/form-check' }, undefined);
});

test('a known move shows its name', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ move: 'bicep-curl' });
  await render(<MovePlaceholder />);
  expect(screen.getByText('Bicep curl')).toBeOnTheScreen();
});
