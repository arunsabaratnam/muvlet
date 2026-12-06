import { fireEvent, render, screen } from '@testing-library/react-native';

import { PRsCard } from './prs-card';
import { mockWorkouts, prsFrom } from './workouts';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

const prs = prsFrom(mockWorkouts(new Date(2026, 11, 6, 18, 0)));

test('lists your three newest bests, plainly', async () => {
  await render(<PRsCard prs={prs.slice(0, 4)} onOpen={() => {}} />);

  expect(screen.getByText('Goblet squat')).toBeOnTheScreen();
  expect(screen.getByText('30 lb × 12')).toBeOnTheScreen();
  expect(screen.getByText('Dumbbell bench press')).toBeOnTheScreen();
  expect(screen.queryByText('Leg press')).not.toBeOnTheScreen();
  expect(screen.queryByText(/^\+/)).not.toBeOnTheScreen();
});

test('opens your workouts and PRs when tapped', async () => {
  const onOpen = jest.fn();
  await render(<PRsCard prs={prs} onOpen={onOpen} />);

  await fireEvent.press(screen.getByLabelText('PRs. Open all your workouts and PRs'));
  expect(onOpen).toHaveBeenCalledTimes(1);
});

test('says when PRs will start showing up', async () => {
  await render(<PRsCard prs={[]} onOpen={() => {}} />);

  expect(screen.getByText('PRs show up from your second time doing a lift.')).toBeOnTheScreen();
});
