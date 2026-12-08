import { fireEvent, render, screen } from '@testing-library/react-native';

import { MAX_TEXT_GROWTH } from '@/constants/theme';

import { Button } from './button';

test('shows its title and calls onPress when tapped', async () => {
  const onPress = jest.fn();
  await render(<Button title="Start" onPress={onPress} />);

  await fireEvent.press(screen.getByText('Start'));

  expect(onPress).toHaveBeenCalledTimes(1);
});

test('the title grows with the text size, but only so far', async () => {
  await render(<Button title="Start" onPress={() => {}} />);
  expect(screen.getByText('Start')).toHaveProp('maxFontSizeMultiplier', MAX_TEXT_GROWTH);
});
