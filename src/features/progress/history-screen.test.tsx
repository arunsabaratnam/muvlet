import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import HistoryScreen, { WorkoutHistory } from './history-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 6, 18, 30));
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

test('lists your PRs and your workouts week by week', async () => {
  await render(<HistoryScreen />);

  expect(screen.getByText('Workouts and PRs')).toBeOnTheScreen();
  expect(screen.getByText('This week')).toBeOnTheScreen();
  expect(screen.getByText('Nov 23 to 29')).toBeOnTheScreen();
  expect(screen.getByText('Nov 16 to 22')).toBeOnTheScreen();
  expect(screen.getAllByText('Legs Day A')).toHaveLength(3);
  expect(screen.getByText('PR · Goblet squat 30 lb × 12')).toBeOnTheScreen();
  expect(screen.getAllByText('5 exercises · 40 min')).toHaveLength(3);
});

test('goes back to Progress', async () => {
  await render(<HistoryScreen />);

  await fireEvent.press(screen.getByText('Progress'));
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('says where workouts will show up before there are any', async () => {
  await render(<WorkoutHistory workouts={[]} now={new Date(2026, 11, 6)} />);

  expect(screen.getByText('Your workouts will show up here.')).toBeOnTheScreen();
  expect(screen.getByText('PRs show up from your second time doing a lift.')).toBeOnTheScreen();
});

test('two workouts on one day each keep their own row', async () => {
  const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
  const lift = { exercise: 'Leg press', short: 'Leg press', value: '140 lb × 12' };
  await render(
    <WorkoutHistory
      now={new Date(2026, 11, 11, 20)}
      workouts={[
        { id: 'pm', day: '2026-12-11', kind: 'pull', title: 'Pull', minutes: 40, exercises: 4, pr: lift, prs: [lift] },
        { id: 'am', day: '2026-12-11', kind: 'legs', title: 'Legs', minutes: 45, exercises: 5, pr: lift, prs: [lift] },
      ]}
    />,
  );
  expect(screen.getByText('Pull')).toBeOnTheScreen();
  expect(screen.getByText('Legs')).toBeOnTheScreen();
  expect(errors.mock.calls.some(([message]) => String(message).includes('same key'))).toBe(false);
  errors.mockRestore();
});
