import { fireEvent, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { addDays, today } from '../log/dates';
import { getDay } from '../log/repo';
import { mealOn, quickItem, renderFood, uncappedText } from '../test-utils';

import SearchScreen from './search-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({})),
}));

const yesterday = addDays(today(), -1);
const seed = [
  mealOn('Oats & berries', [quickItem('Oats', 320, 14)], { day: yesterday, slot: 'breakfast' }),
  mealOn('Lentil soup', [quickItem('Soup', 430, 22)], { day: yesterday }),
];

test('recent meals re-log to today with one tap', async () => {
  const { db } = await renderFood(<SearchScreen />, { seed });
  await fireEvent.press(await screen.findByLabelText('Add Oats & berries'));
  const [entry] = await getDay(db, today());
  expect(entry.name).toBe('Oats & berries');
  expect(entry.items[0].nutrients.calories).toBe(320);
  expect(router.back).toHaveBeenCalled();
});

test('typing filters recent meals', async () => {
  await renderFood(<SearchScreen />, { seed });
  await fireEvent.changeText(await screen.findByLabelText('Search foods'), 'soup');
  expect(screen.getByText('Lentil soup')).toBeOnTheScreen();
  expect(screen.queryByText('Oats & berries')).toBeNull();
});

test('Quick add carries what you typed', async () => {
  await renderFood(<SearchScreen />);
  await fireEvent.changeText(await screen.findByLabelText('Search foods'), 'pad thai');
  await fireEvent.press(screen.getByText('Quick add calories'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/log/quick-add',
    params: { name: 'pad thai' },
  });
});

test('re-logging while looking at yesterday logs it to yesterday', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ day: yesterday });
  const { db } = await renderFood(<SearchScreen />, { seed });
  await fireEvent.press(await screen.findByLabelText('Add Lentil soup'));
  expect((await getDay(db, yesterday)).map((e) => e.name)).toContain('Lentil soup');
  expect(await getDay(db, today())).toHaveLength(0);
  jest.mocked(useLocalSearchParams).mockReturnValue({});
});

test('Search grows with the text size, but only so far', async () => {
  await renderFood(<SearchScreen />, { seed });
  await screen.findByText('Lentil soup');
  expect(uncappedText()).toEqual([]);
});
