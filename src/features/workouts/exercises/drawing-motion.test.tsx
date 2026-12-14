import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Drawing } from './drawing';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => false,
}));

test('the cross-fade hides the start while the finish shows, so the two never sit on top of each other', async () => {
  await render(<Drawing exerciseId="dumbbell-box-squat" size={300} frame="both" />);
  expect(screen.getByLabelText('Dumbbell box squat, start and finish')).toBeTruthy();
  const start = StyleSheet.flatten(screen.getByTestId('drawing-start-layer').props.style);
  const finish = StyleSheet.flatten(screen.getByTestId('drawing-finish-layer').props.style);
  expect(start.opacity).toBe(1);
  expect(finish.opacity).toBe(0);
});
