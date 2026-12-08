import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';

import { addDays, pastDayLabel, today, weekdayOf } from '../log/dates';
import { failing, foodDb, mealOn, quickItem, renderFood, uncappedText } from '../test-utils';

import HistoryScreen from './history-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const now = today();
const ago = (n: number) => addDays(now, -n);

// The canvas week: six days back to yesterday, then today so far.
const WEEK: [number, number, number][] = [
  [6, 2180, 120],
  [5, 2410, 141],
  [4, 1950, 118],
  [3, 2260, 145],
  [2, 2620, 126],
  [1, 2240, 142],
  [0, 1210, 88],
];
const seed = WEEK.map(([back, calories, protein]) =>
  mealOn(`Meals ${back}`, [quickItem('Food', calories, protein)], { day: ago(back) }),
);
const targets = { calories: 2300, protein: 140 };

beforeEach(() => jest.clearAllMocks());

test('the goal card shows the targets, and Edit opens Goal & diet', async () => {
  await renderFood(<HistoryScreen />, { overrides: { targets } });
  expect(await screen.findByText('Get stronger')).toBeOnTheScreen();
  expect(screen.getByText('Your goal')).toBeOnTheScreen();
  expect(screen.getByText('2,300 kcal · 140 g protein a day')).toBeOnTheScreen();
  expect(screen.getByText('265 g carbs · 75 g fat')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit goal' }));
  expect(router.push).toHaveBeenCalledWith('/food/goal');
});

test("the week shows the average, the chart's label and protein hits", async () => {
  await renderFood(<HistoryScreen />, { overrides: { targets }, seed });
  expect(await screen.findByText('Avg 2,277 kcal')).toBeOnTheScreen();
  const days = WEEK.slice(0, 6)
    .map(([back, calories]) => `${weekdayOf(ago(back))} ${calories.toLocaleString('en-US')}`)
    .join(', ');
  expect(
    screen.getByLabelText(
      `Calories each day against the 2,300 kcal goal: ${days}, today 1,210 so far. ` +
        `Protein hit on ${weekdayOf(ago(5))}, ${weekdayOf(ago(3))} and ${weekdayOf(ago(1))}.`,
    ),
  ).toBeOnTheScreen();
  expect(screen.getByText('Hit protein on 3 of 6 days')).toBeOnTheScreen();
});

test('a day with nothing logged says so on the chart, and one logged day reads "of 1 day"', async () => {
  await renderFood(<HistoryScreen />, { overrides: { targets }, seed: [seed[5]] });
  expect(await screen.findByText('Hit protein on 1 of 1 day')).toBeOnTheScreen();
  expect(
    screen.getByLabelText(new RegExp(`^Calories each day .*: ${weekdayOf(ago(6))} no foods logged, .*today no foods logged\\. Protein hit on ${weekdayOf(ago(1))}\\.$`)),
  ).toBeOnTheScreen();
});

test("a day logged only as photos is listed by its meals, and doesn't count in the week", async () => {
  const photoYesterday = [
    ...seed.filter((meal) => meal.day !== ago(1)),
    mealOn('Lunch photo', [], { day: ago(1), photoUri: 'lunch.jpg' }),
  ];
  await renderFood(<HistoryScreen />, { overrides: { targets }, seed: photoYesterday });
  expect(await screen.findByText('Yesterday')).toBeOnTheScreen();
  expect(screen.getByText('1 meal, no foods added')).toBeOnTheScreen();
  expect(screen.queryByText(/^0 kcal/)).toBeNull();
  // Wed and Fri hit protein; yesterday's photo says nothing either way.
  expect(screen.getByText('Hit protein on 2 of 5 days')).toBeOnTheScreen();
  expect(screen.getByText(`Avg ${Math.round((13660 - 2240) / 5).toLocaleString('en-US')} kcal`)).toBeOnTheScreen();
  expect(screen.getByLabelText(new RegExp(`, ${weekdayOf(ago(1))} no foods logged, today`))).toBeOnTheScreen();
});

test('Just meals shows no calories anywhere', async () => {
  await renderFood(<HistoryScreen />, { overrides: { targets, showFirst: 'meals' }, seed });
  expect(await screen.findByText('Avg 132 g protein')).toBeOnTheScreen();
  expect(screen.getByText('140 g protein a day')).toBeOnTheScreen();
  expect(screen.getByLabelText(/^Protein each day against the 140 g goal: /)).toBeOnTheScreen();
  expect(screen.getByText('142 g protein')).toBeOnTheScreen();
  expect(screen.queryByText(/kcal/)).toBeNull();
  expect(screen.queryByLabelText(/kcal/)).toBeNull();
});

test('earlier days list newest first and open their day', async () => {
  await renderFood(<HistoryScreen />, { overrides: { targets }, seed });
  expect(await screen.findByText('Yesterday')).toBeOnTheScreen();
  expect(screen.getByText('2,240 kcal · 142 g protein')).toBeOnTheScreen();
  const labels = screen.getAllByTestId('past-day').map((row) => row.props.accessibilityLabel);
  expect(labels[0]).toMatch(/^Yesterday/);
  expect(labels[1]).toMatch(new RegExp(`^${pastDayLabel(ago(2), now)}`));
  expect(labels).toHaveLength(6);
  await fireEvent.press(screen.getByText('Yesterday'));
  expect(router.push).toHaveBeenCalledWith(`/food/day/${ago(1)}`);
});

test('Show more loads older days', async () => {
  const month = Array.from({ length: 31 }, (_, i) =>
    mealOn(`Meal ${i + 1}`, [quickItem('Food', 500, 30)], { day: ago(i + 1) }),
  );
  await renderFood(<HistoryScreen />, { overrides: { targets }, seed: month });
  expect(await screen.findByText('Yesterday')).toBeOnTheScreen();
  expect(screen.getAllByTestId('past-day')).toHaveLength(30);
  expect(screen.queryByText(pastDayLabel(ago(31), now))).toBeNull();
  await fireEvent.press(screen.getByText('Show more'));
  expect(await screen.findByText(pastDayLabel(ago(31), now))).toBeOnTheScreen();
  expect(screen.queryByText('Show more')).toBeNull();
});

test('with nothing earlier it says so', async () => {
  await renderFood(<HistoryScreen />, { overrides: { targets } });
  expect(await screen.findByText('No earlier meals yet')).toBeOnTheScreen();
});

test('a read that fails offers Try again', async () => {
  await renderFood(<HistoryScreen />, { db: failing(await foodDb({ seed }), 'reads') });
  expect(await screen.findByText("Couldn't load your past meals")).toBeOnTheScreen();
  expect(screen.getByText('Try again')).toBeOnTheScreen();
});

test('all of Past meals grows with the text size, but only so far, in every mode', async () => {
  for (const showFirst of ['meals', 'protein', 'calories'] as const) {
    await renderFood(<HistoryScreen />, { overrides: { targets, showFirst }, seed });
    await screen.findByText('Yesterday');
    expect(uncappedText()).toEqual([]);
  }
});

test('without height, weight and age, Past meals offers daily targets', async () => {
  await renderFood(<HistoryScreen />, {
    answers: { goal: 'Get stronger', sex: null, aboutDone: false, skippedAbout: true },
  });
  expect(await screen.findByText('Want daily targets?')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Add your details' }));
  expect(router.push).toHaveBeenCalledWith('/food/details');
});
