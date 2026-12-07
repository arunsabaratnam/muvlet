import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { PlateBadge } from './plate-badge';

const stamp = (text: string) =>
  StyleSheet.flatten(screen.getByText(text, { includeHiddenElements: true }).props.style);

test('a short unit is stamped at full size', async () => {
  await render(<PlateBadge mark="4" unit="WEEKS" metal="gold" earned />);

  expect(stamp('WEEKS')).toMatchObject({ fontSize: 7.5, letterSpacing: 0.8 });
});

test('a long unit is stamped a little smaller so it stays inside the rim', async () => {
  await render(<PlateBadge mark="25" unit="WORKOUTS" metal="steel" earned={false} />);

  expect(stamp('WORKOUTS')).toMatchObject({ fontSize: 6.8, letterSpacing: 0.5 });
});
