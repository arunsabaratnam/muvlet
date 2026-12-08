import { fireEvent, render, screen } from '@testing-library/react-native';

import { colors } from '@/constants/theme';

import { Field } from './field';

/** The box around a field: its label's parent. */
const boxOf = (label: string) => screen.getByText(label).parent!;

test("a box is outlined only while it's typed in", async () => {
  await render(<Field label="Calories" value="" onChangeText={() => {}} unit="kcal" numeric big />);
  expect(boxOf('Calories')).not.toHaveStyle({ borderColor: colors.primary });
  await fireEvent(screen.getByLabelText('Calories'), 'focus');
  expect(boxOf('Calories')).toHaveStyle({ borderColor: colors.primary });
  await fireEvent(screen.getByLabelText('Calories'), 'blur');
  expect(boxOf('Calories')).not.toHaveStyle({ borderColor: colors.primary });
});
