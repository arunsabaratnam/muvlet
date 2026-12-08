import { fireEvent, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { addDays, pastDayLabel, today } from '../log/dates';
import { getDay } from '../log/repo';
import { useFoodLog } from '../log/store';
import { foodDb, mealOn, quickItem, renderFood, uncappedText } from '../test-utils';

import DayScreen from './day-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const now = today();
const day = addDays(now, -2);
const chili = mealOn('Turkey chili', [quickItem('Chili', 470, 42)], { day, slot: 'dinner', time: '19:00' });
const oats = mealOn('Oats', [quickItem('Oats', 390, 24)], { day, slot: 'breakfast', time: '08:10' });
const targets = { calories: 2300, protein: 140 };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({ day });
});

/** Deletes a meal the way the logged meal screen does, from somewhere else in the app. */
function DeleteButton({ id }: { id: string }) {
  const log = useFoodLog();
  return (
    <Pressable onPress={() => log.remove(id, 'Turkey chili')}>
      <Text>Delete chili</Text>
    </Pressable>
  );
}

test('a past day shows its top card and meals', async () => {
  await renderFood(<DayScreen />, { seed: [chili, oats], overrides: { targets } });
  expect(await screen.findByText('Turkey chili')).toBeOnTheScreen();
  expect(screen.getByText(pastDayLabel(day, now))).toBeOnTheScreen();
  expect(screen.getByText('Meals')).toBeOnTheScreen();
  expect(screen.getByText('Oats')).toBeOnTheScreen();
  // The protein card: 140 g target, 66 g eaten that day.
  expect(screen.getByText('74 g')).toBeOnTheScreen();
  expect(screen.getByText('66 eaten of 140 g')).toBeOnTheScreen();
});

test('a meal opens the logged meal', async () => {
  const db = await foodDb({ seed: [chili] });
  const [entry] = await getDay(db, day);
  await renderFood(<DayScreen />, { db });
  await fireEvent.press(await screen.findByText('Turkey chili'));
  expect(router.push).toHaveBeenCalledWith(`/food/meal/${entry.id}`);
});

test('a deleted meal leaves the day and Undo brings it back', async () => {
  const db = await foodDb({ seed: [chili] });
  const [entry] = await getDay(db, day);
  await renderFood(
    <>
      <DayScreen />
      <DeleteButton id={entry.id} />
    </>,
    { db },
  );
  expect(await screen.findByText('Turkey chili')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Delete chili'));
  expect(await screen.findByText('No meals this day')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Undo'));
  expect(await screen.findByText('Turkey chili')).toBeOnTheScreen();
});

test('Just meals shows no calories', async () => {
  await renderFood(<DayScreen />, { seed: [chili, oats], overrides: { targets, showFirst: 'meals' } });
  expect(await screen.findByText('Turkey chili')).toBeOnTheScreen();
  expect(screen.queryByText(/kcal/)).toBeNull();
});

test("a day that isn't a date has no meals", async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ day: 'soon' });
  await renderFood(<DayScreen />, { seed: [chili] });
  expect(await screen.findByText('No meals this day')).toBeOnTheScreen();
  expect(screen.queryByText(/NaN|undefined/)).toBeNull();
});

test('all of a past day grows with the text size, but only so far', async () => {
  for (const showFirst of ['meals', 'protein', 'calories'] as const) {
    await renderFood(<DayScreen />, { seed: [chili], overrides: { targets, showFirst } });
    await screen.findByText('Turkey chili');
    expect(uncappedText()).toEqual([]);
  }
});

test('an impossible date has no meals and no title', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ day: '2026-13-45' });
  await renderFood(<DayScreen />, { seed: [chili] });
  expect(await screen.findByText('No meals this day')).toBeOnTheScreen();
  // Only the Meals heading: no made-up date for a title.
  expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(['Meals']);
});
