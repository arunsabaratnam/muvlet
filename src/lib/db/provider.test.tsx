import { fireEvent, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import { Text } from 'react-native';

import { DbProvider } from './provider';

const mockOpens = jest.fn();

jest.mock('expo-splash-screen', () => ({ hideAsync: jest.fn() }));
jest.mock('expo-sqlite', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    // Stands in for a database that can't be opened (a full disk, a broken file). Like the
    // real provider, it reports the error while rendering, once its open has failed.
    SQLiteProvider: ({ onError }: { onError: (error: Error) => void }) => {
      useEffect(() => {
        mockOpens();
      }, []);
      onError(new Error('disk full'));
      return null;
    },
    useSQLiteContext: jest.fn(),
  };
});

test("if the data can't be opened, people see why and can try again", async () => {
  const consoleError = jest.spyOn(console, 'error');
  await render(
    <DbProvider>
      <Text>the app</Text>
    </DbProvider>,
  );
  expect(await screen.findByText("Your food data didn't open")).toBeOnTheScreen();
  expect(screen.queryByText('the app')).toBeNull();
  expect(SplashScreen.hideAsync).toHaveBeenCalled();
  const before = mockOpens.mock.calls.length;
  await fireEvent.press(screen.getByText('Try again'));
  expect(mockOpens.mock.calls.length).toBe(before + 1);
  // No "Cannot update a component while rendering a different component".
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});
