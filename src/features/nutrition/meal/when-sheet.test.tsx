import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';

import { addDays, today } from '../log/dates';
import { getDay } from '../log/repo';
import { foodDb, mealOn, quickItem, renderFood } from '../test-utils';

import LoggedMealScreen from './logged-meal-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
  useNavigation: jest.fn(() => ({ addListener: () => () => {} })),
}));
// The swipe itself is a native gesture; here its Remove is simply shown beside each row.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children, renderRightActions }: { children: React.ReactNode; renderRightActions?: () => React.ReactNode }) => (
    <>
      {children}
      {renderRightActions?.()}
    </>
  ),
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

const now = today();
const soup = mealOn('Lentil soup', [quickItem('Soup', 430, 22)], {
  day: now,
  slot: 'lunch',
  time: '12:30',
});

async function openSoup() {
  const db = await foodDb({ seed: [soup] });
  const [entry] = await getDay(db, now);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });
  await renderFood(<LoggedMealScreen />, { db });
  return db;
}

test('moving a meal to yesterday, as dinner, takes it off today', async () => {
  const db = await openSoup();
  await fireEvent.press(await screen.findByText('Today · Lunch · 12:30 PM'));
  await fireEvent.press(screen.getByLabelText('Yesterday'));
  await fireEvent.press(screen.getByLabelText('Dinner'));
  await fireEvent.press(screen.getByLabelText('30 minutes later'));
  await fireEvent.press(screen.getByText('Done'));
  expect(screen.getByText('Yesterday · Dinner · 1:00 PM')).toBeOnTheScreen();
  // Done saves it: no second Save.
  await waitFor(async () => expect(await getDay(db, now)).toHaveLength(0));
  const [moved] = await getDay(db, addDays(now, -1));
  expect(moved).toMatchObject({ name: 'Lentil soup', slot: 'dinner', time: '13:00' });
});

test('Delete, from More, removes the meal and goes back', async () => {
  const db = await openSoup();
  await fireEvent.press(await screen.findByRole('button', { name: 'More' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete meal' }));
  expect(await getDay(db, now)).toHaveLength(0);
  expect(router.back).toHaveBeenCalled();
});
