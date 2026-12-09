import { renderHook } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';

import { useRouteMove } from './route-move';

jest.mock('expo-router', () => ({ useLocalSearchParams: jest.fn() }));

test('an unknown move param redirects to the library (no move is returned)', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ move: 'nope' });
  expect((await renderHook(() => useRouteMove())).result.current).toBeUndefined();
  jest.mocked(useLocalSearchParams).mockReturnValue({ move: 'bicep-curl' });
  expect((await renderHook(() => useRouteMove())).result.current?.id).toBe('bicep-curl');
});
