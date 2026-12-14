import { render, screen } from '@testing-library/react-native';

import { planWeek } from './plan';
import { PlanCard } from './plan-card';

const card = { title: 'Full Body Starter', week: planWeek([1, 3, 5], ['A', 'B']), minutes: 45 };

test("a teen's plan shows protein and no calories", async () => {
  await render(<PlanCard {...card} protein={125} />);
  expect(screen.getByText('125 g')).toBeOnTheScreen();
  expect(screen.getByText('protein a day')).toBeOnTheScreen();
  expect(screen.queryByText('calories a day')).toBeNull();
  expect(screen.queryByText('Food targets')).toBeNull();
});

test('the week names each workout on its day', async () => {
  await render(<PlanCard {...card} calories={2350} protein={125} />);
  expect(screen.getByText('Full Body Starter')).toBeOnTheScreen();
  expect(screen.getByText('3 days')).toBeOnTheScreen();
  expect(screen.getByLabelText('Monday: A')).toBeOnTheScreen();
  expect(screen.getByLabelText('Wednesday: B')).toBeOnTheScreen();
  expect(screen.getByLabelText('Tuesday: rest')).toBeOnTheScreen();
  expect(screen.getByText('2,350')).toBeOnTheScreen();
});
