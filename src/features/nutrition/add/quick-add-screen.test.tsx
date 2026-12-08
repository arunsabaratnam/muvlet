import { act, fireEvent, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Alert } from 'react-native';

import { addDays, slotFor, SLOT_LABELS, today } from '../log/dates';
import { getDay } from '../log/repo';
import { failing, foodDb, renderFood, tryToLeave, uncappedText } from '../test-utils';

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
  useNavigation: () => jest.requireActual<typeof import('../test-utils')>('../test-utils').testNavigation,
  useNavigationContainerRef: () => jest.requireActual<typeof import('../test-utils')>('../test-utils').testNavigation,
}));
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (prevent: boolean, callback: (options: unknown) => void) =>
    jest.requireActual<typeof import('../test-utils')>('../test-utils').usePreventRemoveStandIn(prevent, callback),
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

test('Calories is ready to type into when it opens', async () => {
  await renderFood(<QuickAddScreen />);
  expect(await screen.findByLabelText('Calories')).toHaveProp('autoFocus', true);
  expect(screen.getByLabelText('Protein')).not.toHaveProp('autoFocus', true);
});

test('in Just meals, Protein is ready to type into', async () => {
  await renderFood(<QuickAddScreen />, { overrides: { showFirst: 'meals' } });
  expect(await screen.findByLabelText('Protein')).toHaveProp('autoFocus', true);
});

describe('an empty Calories box', () => {
  let alert: jest.SpyInstance;
  beforeEach(() => (alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})));
  afterEach(() => alert.mockRestore());

  test('asks before logging 0 kcal', async () => {
    const { db } = await renderFood(<QuickAddScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Protein'), '30');
    await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
    expect(alert).toHaveBeenCalledWith(
      'Log without calories?',
      'This counts as 0 kcal toward today.',
      expect.anything(),
    );
    expect(await getDay(db, today())).toEqual([]);
  });

  test('Log anyway logs it at 0 kcal', async () => {
    const { db } = await renderFood(<QuickAddScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Protein'), '30');
    await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
    const buttons: { text: string; onPress: () => void }[] = alert.mock.calls[0][2];
    expect(buttons.map((b) => b.text)).toEqual(['Add calories', 'Log anyway']);
    await act(async () => buttons[1].onPress());
    const [entry] = await getDay(db, today());
    expect(entry.items[0].nutrients).toEqual({ calories: 0, protein: 30, carbs: 0, fat: 0 });
  });

  test('Add calories logs nothing', async () => {
    const { db } = await renderFood(<QuickAddScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Protein'), '30');
    await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
    await act(async () => alert.mock.calls[0][2][0].onPress());
    expect(await getDay(db, today())).toEqual([]);
  });

  test('a double tap on Add asks once', async () => {
    await renderFood(<QuickAddScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Protein'), '30');
    const add = screen.getByRole('button', { name: addLabel() });
    const tap = { nativeEvent: {}, isDefaultPrevented: () => false, preventDefault() {}, stopPropagation() {} };
    await act(async () => {
      add.props.onClick(tap);
      add.props.onClick(tap);
    });
    expect(alert).toHaveBeenCalledTimes(1);
  });

  test('after answering, Add asks again', async () => {
    await renderFood(<QuickAddScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Protein'), '30');
    await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
    await act(async () => alert.mock.calls[0][2][0].onPress());
    await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
    expect(alert).toHaveBeenCalledTimes(2);
  });

  test('Just meals never asks', async () => {
    const { db } = await renderFood(<QuickAddScreen />, { overrides: { showFirst: 'meals' } });
    await fireEvent.changeText(await screen.findByLabelText('Protein'), '30');
    await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
    expect(alert).not.toHaveBeenCalled();
    expect(await getDay(db, today())).toHaveLength(1);
  });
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
  await fireEvent.changeText(await screen.findByLabelText('Calories'), '250');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Late snack');
  await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
  const [entry] = await getDay(db, yesterday);
  expect(entry?.name).toBe('Late snack');
});

test('if saving fails, it says so and Add works again', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderFood(<QuickAddScreen />, { db: failing(await foodDb(), 'writes') });
  await fireEvent.changeText(await screen.findByLabelText('Calories'), '180');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Toast');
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
  expect(uncappedText()).toEqual([]);
});

describe('leaving with something typed', () => {
  let alert: jest.SpyInstance;
  beforeEach(() => (alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})));
  afterEach(() => alert.mockRestore());

  test('opened and left untouched, it asks nothing', async () => {
    await renderFood(<QuickAddScreen />);
    await screen.findByLabelText('Calories');
    expect(await tryToLeave()).toBe(false);
  });

  test('a name carried from Search is no change', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ name: 'pad thai' });
    await renderFood(<QuickAddScreen />);
    await screen.findByDisplayValue('pad thai');
    expect(await tryToLeave()).toBe(false);
  });

  test('with calories typed, it asks before discarding them', async () => {
    await renderFood(<QuickAddScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Calories'), '450');
    expect(await tryToLeave()).toBe(true);
    expect(alert).toHaveBeenCalledWith('Discard changes?', expect.any(String), expect.any(Array));
  });

  test('once logged, it leaves without asking', async () => {
    await renderFood(<QuickAddScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Calories'), '450');
    await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
    expect(router.dismissTo).toHaveBeenCalledWith('/food');
    await tryToLeave();
    expect(alert).not.toHaveBeenCalled();
  });
});
