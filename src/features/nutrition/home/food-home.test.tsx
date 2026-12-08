import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';

import { addDays, dayLabel, today } from '../log/dates';
import { pickPhoto } from '../photos/photos';
import { failing, foodDb, mealOn, quickItem, renderFood, uncappedText } from '../test-utils';

import FoodHome from './food-home';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));

jest.mock('../photos/photos', () => ({ ...jest.requireActual('../photos/photos'), pickPhoto: jest.fn() }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

const now = today();

const oats = mealOn('Oats', [quickItem('Oats', 390, 24)], {
  day: now,
  slot: 'breakfast',
  time: '08:10',
});

test('an empty day says there are no meals yet', async () => {
  await renderFood(<FoodHome />);
  expect(await screen.findByText('No meals yet today')).toBeOnTheScreen();
  expect(screen.getByText(dayLabel(now, now))).toBeOnTheScreen();
});

test('logged meals show with their meal and time', async () => {
  await renderFood(<FoodHome />, { seed: [oats] });
  expect(await screen.findByText('Oats')).toBeOnTheScreen();
  expect(screen.getByText('Breakfast · 8:10')).toBeOnTheScreen();
  expect(screen.getByText('390 kcal')).toBeOnTheScreen();
  expect(screen.getByText('24 g protein')).toBeOnTheScreen();
});

test('the left arrow goes back a day, and next is off on today', async () => {
  const yesterday = addDays(now, -1);
  await renderFood(<FoodHome />, {
    seed: [mealOn('Leftover chili', [quickItem('Chili', 470, 42)], { day: yesterday })],
  });
  expect(await screen.findByText('No meals yet today')).toBeOnTheScreen();
  expect(screen.getByLabelText('Next day')).toBeDisabled();
  await fireEvent.press(screen.getByLabelText('Previous day'));
  expect(await screen.findByText('Leftover chili')).toBeOnTheScreen();
  expect(screen.getByText(dayLabel(yesterday, now))).toBeOnTheScreen();
  expect(screen.getByLabelText('Next day')).toBeEnabled();
});

test('Just meals hides calories in the list', async () => {
  await renderFood(<FoodHome />, { seed: [oats], overrides: { showFirst: 'meals' } });
  expect(await screen.findByText('Oats')).toBeOnTheScreen();
  expect(screen.queryByText('390 kcal')).toBeNull();
});

test('Search logs to the day being looked at', async () => {
  await renderFood(<FoodHome />);
  await fireEvent.press(await screen.findByLabelText('Previous day'));
  await fireEvent.press(screen.getByText('Search'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/log/search',
    params: { day: addDays(now, -1) },
  });
});

test("if the day's meals can't be read, it says so and can try again", async () => {
  await renderFood(<FoodHome />, { db: failing(await foodDb(), 'reads') });
  expect(await screen.findByText("Couldn't load your meals")).toBeOnTheScreen();
  expect(screen.getByText('Try again')).toBeOnTheScreen();
});

test('big figures grow with the text size, but only so far', async () => {
  await renderFood(<FoodHome />, { seed: [oats], overrides: { targets: { protein: 140 } } });
  expect(await screen.findByText('116 g')).toHaveProp('maxFontSizeMultiplier', 1.4);
});

test('all of Food home grows with the text size, but only so far, in every mode', async () => {
  // Search and Snap a meal are the app-wide button, sized for the whole app.
  for (const showFirst of ['meals', 'protein', 'calories'] as const) {
    await renderFood(<FoodHome />, { seed: [oats], overrides: { showFirst, targets: { protein: 140 } } });
    await screen.findByText('Oats');
    expect(uncappedText()).toEqual([]);
  }
});

test("a meal's photo shows from the app's photos folder", async () => {
  await renderFood(<FoodHome />, { seed: [{ ...oats, photoUri: 'abc.jpg' }] });
  const photo = await screen.findByTestId('meal-photo');
  expect(JSON.stringify(photo.props.source)).toContain('"uri":"file:///documents/photos/abc.jpg"');
});

test('Snap a meal opens the photo sheet, and a picked photo opens the meal', async () => {
  jest.mocked(pickPhoto).mockResolvedValue({ status: 'picked', name: 'p.jpg' });
  await renderFood(<FoodHome />);
  await fireEvent.press(await screen.findByText('Snap a meal'));
  await fireEvent.press(screen.getByText('Choose from photos'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log/photo-meal', params: { photo: 'p.jpg' } });
});

test("Food's Past meals button opens Past meals", async () => {
  await renderFood(<FoodHome />);
  await fireEvent.press(await screen.findByLabelText('Past meals'));
  expect(router.push).toHaveBeenCalledWith('/food/history');
});

test('Goal & diet opens from Food', async () => {
  await renderFood(<FoodHome />);
  await fireEvent.press(await screen.findByLabelText('Goal & diet'));
  expect(router.push).toHaveBeenCalledWith('/food/goal');
});

test('Food offers daily targets without height, weight and age, and Add opens Your details', async () => {
  for (const answers of [{ goal: 'Get stronger' as const, sex: null, aboutDone: false, skippedAbout: true }, null]) {
    jest.mocked(router.push).mockClear();
    await renderFood(<FoodHome />, { answers });
    expect(await screen.findByText('Want daily targets?')).toBeOnTheScreen();
    expect(screen.getByText('Add your height, weight and age.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add your details' }));
    expect(router.push).toHaveBeenCalledWith('/food/details');
  }
});

test('no daily targets card once details are known', async () => {
  await renderFood(<FoodHome />);
  expect(await screen.findByText('No meals yet today')).toBeOnTheScreen();
  expect(screen.queryByText('Want daily targets?')).toBeNull();
});

test('a past day being looked at stays on its date at midnight', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 7, 23, 59, 30));
  try {
    await renderFood(<FoodHome />);
    await fireEvent.press(await screen.findByLabelText('Previous day'));
    expect(await screen.findByText(dayLabel('2026-12-06', '2026-12-07'))).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    // Now it's the 8th, and the 6th is still the day showing.
    expect(await screen.findByText(dayLabel('2026-12-06', '2026-12-08'))).toBeOnTheScreen();
  } finally {
    jest.useRealTimers();
  }
});
