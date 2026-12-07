import { act, fireEvent, screen } from '@testing-library/react-native';
import 'react-native-gesture-handler/jestSetup';
import { AccessibilityInfo, Pressable, Text } from 'react-native';

import { today } from '../log/dates';
import { useDayLog, useFoodLog } from '../log/store';
import { mealOn, quickItem, renderFood } from '../test-utils';

import FoodHome from './food-home';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));

const seed = [mealOn('Chicken rice bowl', [quickItem('Bowl', 580, 44)], { day: today() })];

/** Stands in for the logged-meal screen's Delete button. */
function DeleteFirst() {
  const log = useFoodLog();
  const { entries } = useDayLog(today());
  const first = entries[0];
  return first ? (
    <Pressable onPress={() => log.remove(first.id, first.name)}>
      <Text>delete it</Text>
    </Pressable>
  ) : null;
}

test('deleting shows a toast, and Undo puts the meal back', async () => {
  await renderFood(
    <>
      <FoodHome />
      <DeleteFirst />
    </>,
    { seed: [mealOn('Chicken rice bowl', [quickItem('Bowl', 580, 44)], { day: today() })] },
  );
  await fireEvent.press(await screen.findByText('delete it'));
  expect(await screen.findByText('Chicken rice bowl deleted')).toBeOnTheScreen();
  expect(screen.getByText('No meals yet today')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Undo'));
  expect(await screen.findByText('Chicken rice bowl')).toBeOnTheScreen();
  expect(screen.queryByText('Chicken rice bowl deleted')).toBeNull();
});

test('a delete is announced to VoiceOver', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await renderFood(
    <>
      <FoodHome />
      <DeleteFirst />
    </>,
    { seed },
  );
  await fireEvent.press(await screen.findByText('delete it'));
  expect(announce).toHaveBeenCalledWith('Chicken rice bowl deleted. Undo is available.');
  announce.mockRestore();
});

test('with VoiceOver on, Undo stays long enough to reach', async () => {
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
  await renderFood(
    <>
      <FoodHome />
      <DeleteFirst />
    </>,
    { seed },
  );
  jest.useFakeTimers();
  await fireEvent.press(await screen.findByText('delete it'));
  await act(async () => {
    jest.advanceTimersByTime(10_000);
  });
  expect(screen.getByText('Chicken rice bowl deleted')).toBeOnTheScreen();
  await act(async () => {
    jest.advanceTimersByTime(10_000);
  });
  expect(screen.queryByText('Chicken rice bowl deleted')).toBeNull();
  jest.useRealTimers();
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockRestore();
});
