import { act, fireEvent, screen } from '@testing-library/react-native';
import { Alert, Dimensions } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';

import { slotFor, SLOT_LABELS, today } from '../log/dates';
import { getDay } from '../log/repo';
import { RemountOnTextSize } from '@/components/remount-on-text-size';

import { pickPhoto } from '../photos/photos';
import { failingTransaction, foodDb, renderFood, slowReads, slowWrites } from '../test-utils';

import { saveCustomFood, searchCustomFoods } from './custom-foods';
import LabelScreen from './label-screen';

const mockListeners: Record<string, () => void> = {};

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    dismiss: jest.fn(),
    setParams: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: jest.fn(() => ({})),
  useNavigation: jest.fn(() => ({
    addListener: (event: string, listener: () => void) => {
      mockListeners[event] = listener;
      return () => delete mockListeners[event];
    },
  })),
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

const photo = (name: string) => new File(new Directory(Paths.document, 'photos'), name);
const addLabel = () => `Add to ${SLOT_LABELS[slotFor(new Date())].toLowerCase()}`;
const type = async (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

async function fillBar() {
  await type('Food name', 'Protein bar');
  await type('Serving size', '1 bar');
  await type('Grams per serving', '60');
  await type('Calories', '240');
  await type('Protein', '20');
  await type('Carbs', '22');
  await type('Fat', '8');
}

beforeEach(() => {
  jest.mocked(router.dismissTo).mockClear();
  jest.mocked(useLocalSearchParams).mockReturnValue({ photo: 'l1.jpg' });
  photo('l1.jpg').create();
});

test("a label's numbers log one serving and save the food", async () => {
  const { db } = await renderFood(<LabelScreen />);
  await screen.findByLabelText('Food name');
  await fillBar();
  expect(screen.getByText('1 bar (60 g)')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
  const [entry] = await getDay(db, today());
  expect(entry).toMatchObject({ name: 'Protein bar', photoUri: 'l1.jpg' });
  expect(entry.items[0]).toMatchObject({
    foodId: expect.stringMatching(/^custom:/),
    amountLabel: '1 bar (60 g)',
    grams: 60,
    nutrients: { calories: 240, protein: 20, carbs: 22, fat: 8 },
  });
  const [saved] = await searchCustomFoods(db, 'protein bar');
  expect(saved).toMatchObject({ servingLabel: '1 bar', servingGrams: 60, photoUri: 'l1.jpg' });
  expect(router.dismissTo).toHaveBeenCalledWith('/food');
});

test('two servings double it', async () => {
  const { db } = await renderFood(<LabelScreen />);
  await screen.findByLabelText('Food name');
  await fillBar();
  await fireEvent.press(screen.getByLabelText('More'));
  expect(screen.getByText('1½ bars (90 g)')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('More'));
  expect(screen.getByText('2 bars (120 g)')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
  expect((await getDay(db, today()))[0].items[0].nutrients.calories).toBe(480);
});

test('servings never go below a quarter', async () => {
  await renderFood(<LabelScreen />);
  await screen.findByLabelText('Food name');
  await fillBar();
  for (let i = 0; i < 3; i++) await fireEvent.press(screen.getByLabelText('Less'));
  expect(screen.getByText('¼ bar (15 g)')).toBeOnTheScreen();
});

test('unchecking Save logs it without saving the food', async () => {
  const { db } = await renderFood(<LabelScreen />);
  await screen.findByLabelText('Food name');
  await fillBar();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Save to my foods' }));
  await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
  expect((await getDay(db, today()))[0].items[0].foodId).toBeNull();
  expect(await searchCustomFoods(db, 'protein')).toEqual([]);
});

test("1,200 reads as 1200 and blanks count as 0, but a label with nothing on it can't be added", async () => {
  const { db } = await renderFood(<LabelScreen />);
  await screen.findByLabelText('Food name');
  expect(screen.getByRole('button', { name: addLabel() })).toBeDisabled();
  await type('Food name', 'Cake');
  expect(screen.getByRole('button', { name: addLabel() })).toBeDisabled();
  await type('Calories', '1,200');
  await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
  expect((await getDay(db, today()))[0].items[0].nutrients).toEqual({ calories: 1200, protein: 0, carbs: 0, fat: 0 });
});

test('a number too big to be real is refused', async () => {
  await renderFood(<LabelScreen />);
  await screen.findByLabelText('Food name');
  await type('Food name', 'Cake');
  await type('Calories', '25000');
  expect(screen.getByRole('button', { name: addLabel() })).toBeDisabled();
});

test('Just meals asks for no calories', async () => {
  await renderFood(<LabelScreen />, { overrides: { showFirst: 'meals' } });
  expect(await screen.findByLabelText('Protein')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Calories')).toBeNull();
});

test('a saved food opens with its numbers to log again', async () => {
  const db = await foodDb();
  const saved = await saveCustomFood(db, {
    name: 'Protein bar',
    servingLabel: '1 bar',
    servingGrams: 60,
    perServing: { calories: 240, protein: 20, carbs: 22, fat: 8 },
    photoUri: null,
  });
  jest.mocked(useLocalSearchParams).mockReturnValue({ food: saved.id });
  await renderFood(<LabelScreen />, { db });
  expect(await screen.findByDisplayValue('Protein bar')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('240')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: addLabel() }));
  expect((await getDay(db, today()))[0].items[0].foodId).toBe(`custom:${saved.id}`);
  expect(await searchCustomFoods(db, 'protein')).toHaveLength(1);
});

test('leaving without adding deletes the new photo', async () => {
  await renderFood(<LabelScreen />);
  await screen.findByLabelText('Food name');
  await act(async () => mockListeners.beforeRemove());
  expect(photo('l1.jpg').exists).toBe(false);
});

test('leaving during the save keeps the photo of the food just saved', async () => {
  const base = await foodDb();
  const { db, open } = slowWrites(base);
  await renderFood(<LabelScreen />, { db });
  await screen.findByLabelText('Food name');
  await fillBar();
  // A tap that doesn't wait for the save to finish (fireEvent would).
  const add = screen.getByRole('button', { name: addLabel() });
  const tap = { nativeEvent: {}, isDefaultPrevented: () => false, preventDefault() {}, stopPropagation() {} };
  await act(async () => {
    add.props.onClick(tap);
  });
  // Swiped away while the save is still writing.
  await act(async () => mockListeners.beforeRemove());
  expect(photo('l1.jpg').exists).toBe(true);
  await act(async () => open());
  expect(await searchCustomFoods(base, 'Protein bar')).toHaveLength(1);
  expect(photo('l1.jpg').exists).toBe(true);
});

test('a retry after a failed log saves the food once, and leaving keeps its photo', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const base = await foodDb();
  // The food saves (a plain write); logging it (the first transaction) fails.
  await renderFood(<LabelScreen />, { db: failingTransaction(base, 1) });
  await screen.findByLabelText('Food name');
  await fillBar();
  await fireEvent.press(screen.getByText(addLabel()));
  expect(Alert.alert).toHaveBeenCalled();
  // Leaving now would strand the saved food without its photo.
  await act(async () => mockListeners.beforeRemove());
  expect(photo('l1.jpg').exists).toBe(true);
  await fireEvent.press(screen.getByText(addLabel()));
  expect(await searchCustomFoods(base, 'Protein bar')).toHaveLength(1);
  expect(await getDay(base, today())).toHaveLength(1);
});

test("a saved food that can't be found says so", async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ food: 'nope' });
  await renderFood(<LabelScreen />);
  expect(await screen.findByText("This food isn't saved any more")).toBeOnTheScreen();
  expect(screen.getByLabelText('Back')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Food name')).toBeNull();
});

test('while a saved food loads there is a way back', async () => {
  const base = await foodDb();
  const saved = await saveCustomFood(base, { name: 'Bar', servingLabel: '1 bar', servingGrams: 60, perServing: { calories: 240, protein: 20, carbs: 22, fat: 8 }, photoUri: null });
  jest.mocked(useLocalSearchParams).mockReturnValue({ food: saved.id });
  const { db, open } = slowReads(base, 'custom_food');
  await renderFood(<LabelScreen />, { db });
  expect(await screen.findByLabelText('Back')).toBeOnTheScreen();
  await act(async () => open());
  expect(await screen.findByDisplayValue('Bar')).toBeOnTheScreen();
});

test('after Retake, a redraw at a new text size keeps the new photo', async () => {
  // Picking copies the photo into the app's photos, as the real picker does.
  jest.mocked(pickPhoto).mockImplementation(async () => {
    if (!photo('l2.jpg').exists) photo('l2.jpg').create();
    return { status: 'picked', name: 'l2.jpg' };
  });
  // The route's params change as the app's would.
  jest.mocked(router.setParams).mockImplementation((changes) => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ photo: 'l1.jpg', ...(changes as object) } as never);
  });
  await renderFood(
    <RemountOnTextSize>
      <LabelScreen />
    </RemountOnTextSize>,
  );
  await fireEvent.press(await screen.findByText('Retake'));
  await fireEvent.press(screen.getByText('Take a photo'));
  const window = Dimensions.get('window');
  await act(async () => Dimensions.set({ window: { ...window, fontScale: 1.353 } }));
  expect(JSON.stringify(screen.getByTestId('photo-header').props.source)).toContain('photos/l2.jpg');
  // The redraw isn't leaving: the photo stays on the phone.
  expect(photo('l2.jpg').exists).toBe(true);
  await act(async () => Dimensions.set({ window }));
});

test('a redraw at a new text size keeps the label photo', async () => {
  await renderFood(
    <RemountOnTextSize>
      <LabelScreen />
    </RemountOnTextSize>,
  );
  await screen.findByText('Retake');
  const window = Dimensions.get('window');
  await act(async () => Dimensions.set({ window: { ...window, fontScale: 1.353 } }));
  expect(photo('l1.jpg').exists).toBe(true);
  expect(JSON.stringify(screen.getByTestId('photo-header').props.source)).toContain('photos/l1.jpg');
  await act(async () => Dimensions.set({ window }));
});
