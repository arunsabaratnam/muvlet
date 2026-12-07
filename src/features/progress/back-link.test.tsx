import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { colors } from '@/constants/theme';
import { contrastRatio } from '@/test/contrast';

import { BackLink } from './back-link';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() },
}));

afterEach(() => {
  jest.clearAllMocks();
});

test('goes back when there is somewhere to go back to', async () => {
  jest.mocked(router.canGoBack).mockReturnValue(true);
  await render(<BackLink label="Progress" />);

  await fireEvent.press(screen.getByText('Progress'));
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('opened straight from a link, it goes to Progress instead of nowhere', async () => {
  jest.mocked(router.canGoBack).mockReturnValue(false);
  await render(<BackLink label="Progress" />);

  await fireEvent.press(screen.getByText('Progress'));
  expect(router.back).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/progress');
});

test('a page elsewhere can name where to go instead', async () => {
  jest.mocked(router.canGoBack).mockReturnValue(false);
  await render(<BackLink label="For you" fallback="/today/for-you" />);

  await fireEvent.press(screen.getByText('For you'));
  expect(router.replace).toHaveBeenCalledWith('/today/for-you');
});

test('the label is readable on the page and on white', async () => {
  await render(<BackLink label="Progress" />);
  const { color } = StyleSheet.flatten(screen.getByText('Progress').props.style);
  expect(contrastRatio(color, colors.background)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(color, colors.surface)).toBeGreaterThanOrEqual(4.5);
});
