import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import FormCheckLayout from '@/app/(tabs)/form-check/_layout';

/** The screens the layout declares, with their options. */
const mockScreens: { name: string; options?: Record<string, unknown> }[] = [];
jest.mock('expo-router', () => {
  const Stack = ({ children }: { children?: ReactNode }) => children ?? null;
  Stack.Screen = function Screen(props: { name: string; options?: Record<string, unknown> }) {
    mockScreens.push(props);
    return null;
  };
  return { Stack };
});
jest.mock('@/features/form-check/store', () => ({ FormCheckProvider: ({ children }: { children: ReactNode }) => children }));

test('a set in progress has no swipe back, so it only ends from the screen', async () => {
  await render(<FormCheckLayout />);
  expect(mockScreens).toContainEqual({ name: 'session/[move]', options: { gestureEnabled: false } });
});
