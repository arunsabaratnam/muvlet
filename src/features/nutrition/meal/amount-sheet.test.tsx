import { fireEvent, render, screen, within } from '@testing-library/react-native';
import 'react-native-gesture-handler/jestSetup';

import { AmountSheet } from './amount-sheet';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

test('the grams field sits in a keyboard-avoiding view, so the keyboard never covers it', async () => {
  await render(<AmountSheet visible name="Banana" grams={126} onDone={jest.fn()} onClose={jest.fn()} />);
  expect(within(screen.getByTestId('sheet-keyboard')).getByLabelText('Grams')).toBeOnTheScreen();
});

test('Done gives back the grams typed', async () => {
  const onDone = jest.fn();
  await render(<AmountSheet visible name="Banana" grams={126} onDone={onDone} onClose={jest.fn()} />);
  await fireEvent.changeText(screen.getByLabelText('Grams'), '200');
  await fireEvent.press(screen.getByText('Done'));
  expect(onDone).toHaveBeenCalledWith(200);
});
