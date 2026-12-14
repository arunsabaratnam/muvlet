import { render, screen } from '@testing-library/react-native';

import { Drawing } from './drawing';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

test('renders two labelled frames with Reduce Motion on', async () => {
  await render(<Drawing exerciseId="dumbbell-bench-press" size={300} frame="both" />);
  expect(screen.getByText('Start')).toBeTruthy();
  expect(screen.getByText('Finish')).toBeTruthy();
  expect(screen.getByLabelText('Dumbbell bench press, start')).toBeTruthy();
  expect(screen.getByLabelText('Dumbbell bench press, finish')).toBeTruthy();
});

test('shows one frame as a thumbnail', async () => {
  await render(<Drawing exerciseId="dumbbell-bench-press" size={54} />);
  expect(screen.getByLabelText('Dumbbell bench press')).toBeTruthy();
  expect(screen.queryByText('Start')).toBeNull();
});

test('falls back to the Form check figure for bodyweight-squat', async () => {
  await render(<Drawing exerciseId="bodyweight-squat" size={54} />);
  expect(screen.getByTestId('drawing-figure')).toBeTruthy();
});

test('shows a plain tile for an exercise with no drawing', async () => {
  await render(<Drawing exerciseId="lat-pulldown" size={54} />);
  expect(screen.getByTestId('drawing-tile')).toBeTruthy();
  expect(screen.getByText('L')).toBeTruthy();
});
