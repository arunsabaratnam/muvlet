import { fireEvent, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Alert } from 'react-native';

import { addDays, slotFor, SLOT_LABELS, today } from '../log/dates';
import { getDay } from '../log/repo';
import { failing, foodDb, renderFood, uncappedText } from '../test-utils';

import QuickAddScreen from './quick-add-screen';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: jest.fn(() => ({})),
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

const addLabel = () => `Add to ${SLOT_LABELS[slotFor(new Date())].toLowerCase()}`;

beforeEach(() => {
  jest.mocked(router.dismissTo).mockClear();
  jest.mocked(useLocalSearchParams).mockReturnValue({});
});

test('Add stays off until there is something to add', async () => {
  await renderFood(<QuickAddScreen />);
  expect(await screen.findByText(addLabel())).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: addLabel() })).toBeDisabled();
});

test('a name alone is enough', async () => {
  await renderFood(<QuickAddScreen />);
  await fireEvent.changeText(await screen.findByLabelText('Name'), 'Office cake');
  expect(screen.getByRole('button', { name: addLabel() })).toBeEnabled();
});

test('adding logs it to the meal for now and closes logging, back to Food', async () => {
  const { db } = await renderFood(<QuickAddScreen />);
  await fireEvent.changeText(await screen.findByLabelText('Calories'), '450');
  await fireEvent.changeText(screen.getByLabelText('Protein'), '1,5');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Pad thai');
  await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
  const [entry] = await getDay(db, today());
  expect(entry.name).toBe('Pad thai');
  expect(entry.slot).toBe(slotFor(new Date()));
  expect(entry.items[0].nutrients).toEqual({ calories: 450, protein: 1.5, carbs: 0, fat: 0 });
  expect(router.dismissTo).toHaveBeenCalledWith('/food');
});

test('the name carries over from search', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ name: 'pad thai' });
  await renderFood(<QuickAddScreen />);
  expect(await screen.findByDisplayValue('pad thai')).toBeOnTheScreen();
});

test('Just meals asks for no calories', async () => {
  await renderFood(<QuickAddScreen />, { overrides: { showFirst: 'meals' } });
  expect(await screen.findByLabelText('Protein')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Calories')).toBeNull();
});

test('a calorie number too big to be real is refused', async () => {
  await renderFood(<QuickAddScreen />);
  await fireEvent.changeText(await screen.findByLabelText('Calories'), '25000');
  expect(screen.getByRole('button', { name: addLabel() })).toBeDisabled();
});

test('it logs to the day being looked at', async () => {
  const yesterday = addDays(today(), -1);
  jest.mocked(useLocalSearchParams).mockReturnValue({ day: yesterday });
  const { db } = await renderFood(<QuickAddScreen />);
  await fireEvent.changeText(await screen.findByLabelText('Name'), 'Late snack');
  await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
  const [entry] = await getDay(db, yesterday);
  expect(entry?.name).toBe('Late snack');
});

test('if saving fails, it says so and Add works again', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderFood(<QuickAddScreen />, { db: failing(await foodDb(), 'writes') });
  await fireEvent.changeText(await screen.findByLabelText('Name'), 'Toast');
  await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
  expect(alert).toHaveBeenCalledWith("Couldn't save that", expect.any(String));
  expect(screen.getByRole('button', { name: addLabel() })).toBeEnabled();
  expect(router.dismissTo).not.toHaveBeenCalled();
  alert.mockRestore();
});

test('opened from Search, it has a back button rather than a close', async () => {
  await renderFood(<QuickAddScreen />);
  expect(await screen.findByLabelText('Back')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Close')).toBeNull();
});

test('Quick add grows with the text size, but only so far', async () => {
  await renderFood(<QuickAddScreen />);
  await screen.findByText('Quick add');
  expect(uncappedText([addLabel()])).toEqual([]);
});
