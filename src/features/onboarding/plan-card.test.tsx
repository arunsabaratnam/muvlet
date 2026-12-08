import { render, screen } from '@testing-library/react-native';

import { DEFAULT_ANSWERS } from './answers';
import { buildPlan } from './plan';
import { PlanCard } from './plan-card';

test("a teen's plan shows protein and no calories", async () => {
  await render(<PlanCard plan={buildPlan({ ...DEFAULT_ANSWERS, sex: 'Male', age: 15 })} />);
  expect(screen.getByText('125 g')).toBeOnTheScreen();
  expect(screen.getByText('protein a day')).toBeOnTheScreen();
  expect(screen.queryByText('calories a day')).toBeNull();
  expect(screen.queryByText('Food targets')).toBeNull();
});
