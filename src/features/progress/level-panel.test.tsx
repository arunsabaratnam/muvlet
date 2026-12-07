import { render, screen } from '@testing-library/react-native';

import { LevelPanel } from './level-panel';

test('shows your XP and the next level total, with no guess', async () => {
  await render(<LevelPanel points={2080} keptWeeks={0} />);

  expect(screen.getByText('Gym Rookie')).toBeOnTheScreen();
  expect(screen.getByText('2,080')).toBeOnTheScreen();
  expect(screen.getByText('XP')).toBeOnTheScreen();
  expect(screen.getByText('of 2,200')).toBeOnTheScreen();
  expect(screen.queryByText(/workouts? to/)).not.toBeOnTheScreen();
  expect(screen.getByLabelText('Level 4, Gym Rookie, 2,080 XP of 2,200.')).toBeOnTheScreen();
});

test('a level waiting on kept weeks says what it needs, as a fact', async () => {
  await render(<LevelPanel points={12400} keptWeeks={6} />);

  expect(screen.getByText('12,400')).toBeOnTheScreen();
  expect(screen.queryByText(/^of /)).not.toBeOnTheScreen();
  expect(screen.getByText('Level 9 needs 10 kept weeks · 6 so far')).toBeOnTheScreen();
  expect(
    screen.getByLabelText(
      'Level 8, Confident Lifter, 12,400 XP. Level 9 needs 10 kept weeks, 6 so far.',
    ),
  ).toBeOnTheScreen();
});

test('the top level shows only your XP', async () => {
  await render(<LevelPanel points={28600} keptWeeks={26} />);

  expect(screen.getByText('Lifer')).toBeOnTheScreen();
  expect(screen.getByText('28,600')).toBeOnTheScreen();
  expect(screen.queryByText(/^of /)).not.toBeOnTheScreen();
  expect(screen.queryByText(/needs/)).not.toBeOnTheScreen();
});
