import { fireEvent, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';

import { addDays, today } from '../log/dates';
import { getDay } from '../log/repo';
import { failing, foodDb, quickItem, renderFood } from '../test-utils';

import LogSavedMealScreen from './log-saved-meal-screen';
import { saveSavedMeal } from './saved-meals';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    dismiss: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: jest.fn(() => ({})),
  useNavigation: jest.fn(() => ({ addListener: () => () => {} })),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

const chili = {
  name: 'My turkey chili',
  photoUri: null,
  makes: 4,
  items: [quickItem('Ground turkey', 900, 120), quickItem('Kidney beans', 980, 48)],
};

async function openChili(params: Record<string, string> = {}) {
  const db = await foodDb();
  const meal = await saveSavedMeal(db, chili);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: meal.id, ...params });
  await renderFood(<LogSavedMealScreen />, { db });
  await screen.findByText('My turkey chili');
  return { db, meal };
}

beforeEach(() => {
  jest.mocked(router.dismissTo).mockClear();
  jest.mocked(router.push).mockClear();
});

test('opens on 1 serving with its numbers', async () => {
  await openChili();
  expect(screen.getByText('Makes 4 servings')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '1 serving, 470 kcal' })).toBeSelected();
  expect(screen.getAllByText('470 kcal').length).toBeGreaterThan(0);
  expect(screen.getByRole('button', { name: 'Log 1 serving' })).toBeEnabled();
});

test('2 servings doubles the numbers, and the button says so', async () => {
  await openChili();
  await fireEvent.press(screen.getByRole('button', { name: '2 servings, 940 kcal' }));
  expect(screen.getByRole('button', { name: 'Log 2 servings' })).toBeOnTheScreen();
  expect(screen.getAllByText('940 kcal').length).toBeGreaterThan(1);
});

test('Other amount takes 1.5 servings, and never less than a quarter', async () => {
  await openChili();
  await fireEvent.press(screen.getByText('Other amount'));
  await fireEvent.changeText(screen.getByLabelText('Servings'), '0.1');
  expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Servings'), '1,5');
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByRole('button', { name: 'Log 1½ servings' })).toBeOnTheScreen();
});

test('Other amount starts empty, so typing 2 means 2 servings, not 12', async () => {
  await openChili();
  await fireEvent.press(screen.getByText('Other amount'));
  const field = screen.getByLabelText('Servings');
  expect(field).toHaveDisplayValue('');
  expect(field).toHaveProp('placeholder', '1');
  expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
  await fireEvent.changeText(field, '2');
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByRole('button', { name: 'Log 2 servings' })).toBeOnTheScreen();
});

test('logging adds the meal to the day being looked at, then closes', async () => {
  const yesterday = addDays(today(), -1);
  const { db, meal } = await openChili({ day: yesterday });
  await fireEvent.press(screen.getByRole('button', { name: 'Log 1 serving' }));
  const [entry] = await getDay(db, yesterday);
  expect(entry).toMatchObject({ name: 'My turkey chili', savedMealId: meal.id, servings: 1 });
  expect(router.dismissTo).toHaveBeenCalledWith('/food');
});

test('Edit meal opens the editor', async () => {
  const { meal } = await openChili();
  await fireEvent.press(screen.getByText('Edit meal'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log/edit-meal/[id]', params: { id: meal.id } });
});

test("a meal that's no longer saved says so", async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'nope' });
  await renderFood(<LogSavedMealScreen />);
  expect(await screen.findByText("This meal isn't saved any more")).toBeOnTheScreen();
  expect(screen.getByLabelText('Back')).toBeOnTheScreen();
});

test('Just meals shows protein on the tiles, not calories', async () => {
  const db = await foodDb({ overrides: { showFirst: 'meals' } });
  const meal = await saveSavedMeal(db, chili);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: meal.id });
  await renderFood(<LogSavedMealScreen />, { db });
  expect(await screen.findByRole('button', { name: '1 serving, 42 g protein' })).toBeOnTheScreen();
  expect(screen.queryByText(/kcal/)).toBeNull();
});

test("a saved meal that can't be read says Couldn't load", async () => {
  const db = await foodDb();
  const meal = await saveSavedMeal(db, chili);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: meal.id });
  await renderFood(<LogSavedMealScreen />, { db: failing(db, 'reads') });
  expect(await screen.findByText("Couldn't load this meal")).toBeOnTheScreen();
});
