import { act, fireEvent, screen } from '@testing-library/react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';
import { Alert, Dimensions, Pressable, Text } from 'react-native';

import { RemountOnTextSize } from '@/components/remount-on-text-size';

import { today, slotFor, SLOT_LABELS } from '../log/dates';
import { getDay } from '../log/repo';
import { listSavedMeals, perServing } from '../meals/saved-meals';
import { pressAlertButton, quickItem, renderFood, tryToLeave } from '../test-utils';

import { useMealDraft } from './meal-draft';
import PhotoMealScreen from './photo-meal-screen';
import { pickPhoto } from './photos';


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
  useNavigation: jest.fn(() => jest.requireActual<typeof import('../test-utils')>('../test-utils').testNavigation),
  useNavigationContainerRef: () => jest.requireActual<typeof import('../test-utils')>('../test-utils').testNavigation,
}));
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (prevent: boolean, callback: (options: unknown) => void) =>
    jest.requireActual<typeof import('../test-utils')>('../test-utils').usePreventRemoveStandIn(prevent, callback),
}));
jest.mock('./photos', () => ({ ...jest.requireActual('./photos'), pickPhoto: jest.fn() }));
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
const slot = () => SLOT_LABELS[slotFor(new Date())];

/** Shows what the photo meal's draft holds. */
function DraftProbe() {
  const { items } = useMealDraft();
  return <Text>{items.length ? `draft: ${items.map((i) => i.name).join(', ')}` : 'draft: empty'}</Text>;
}

/** Stands in for Search adding a food to the photo meal. */
function AddBanana() {
  const draft = useMealDraft();
  return (
    <Pressable onPress={() => draft.add({ ...quickItem('Banana', 122, 1), foodId: '1004', grams: 126 })}>
      <Text>add a banana</Text>
    </Pressable>
  );
}

beforeEach(() => {
  jest.mocked(router.dismissTo).mockClear();
  jest.mocked(router.push).mockClear();
  jest.mocked(useLocalSearchParams).mockReturnValue({ photo: 'p1.jpg' });
  photo('p1.jpg').create();
});

test('the meal starts named after its slot, with the photo', async () => {
  await renderFood(<PhotoMealScreen />);
  expect(await screen.findByDisplayValue(slot())).toBeOnTheScreen();
  expect(JSON.stringify(screen.getByTestId('photo-header').props.source)).toContain('photos/p1.jpg');
});

test('a meal named from Search starts with those words', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ photo: 'p1.jpg', name: 'pad thai' });
  await renderFood(<PhotoMealScreen />);
  expect(await screen.findByDisplayValue('pad thai')).toBeOnTheScreen();
});

test('foods added from Search land in the meal, and Add item opens Search for it', async () => {
  await renderFood(
    <>
      <PhotoMealScreen />
      <AddBanana />
    </>,
  );
  await fireEvent.press(await screen.findByText('add a banana'));
  expect(await screen.findByText('Banana')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Add item'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log/search', params: { addTo: 'draft' } });
});

test('Log meal logs the photo, items and portion, then closes', async () => {
  const { db } = await renderFood(
    <>
      <PhotoMealScreen />
      <AddBanana />
    </>,
  );
  await fireEvent.press(await screen.findByText('add a banana'));
  await fireEvent.press(screen.getByLabelText('Half'));
  await fireEvent.press(screen.getByText('Log meal'));
  const [entry] = await getDay(db, today());
  expect(entry).toMatchObject({ name: slot(), photoUri: 'p1.jpg', portion: 0.5 });
  expect(entry.items.map((i) => i.name)).toEqual(['Banana']);
  expect(router.dismissTo).toHaveBeenCalledWith('/food');
  // Logging keeps the photo, and the screen goes without asking.
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await tryToLeave();
  expect(alert).not.toHaveBeenCalled();
  expect(photo('p1.jpg').exists).toBe(true);
  alert.mockRestore();
});

test('a photo with nothing added can still be logged', async () => {
  const { db } = await renderFood(<PhotoMealScreen />);
  await fireEvent.press(await screen.findByText('Log meal'));
  expect((await getDay(db, today()))[0]).toMatchObject({ photoUri: 'p1.jpg', items: [] });
});

test('leaving without logging asks first; Discard deletes the photo and the foods', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderFood(
    <>
      <PhotoMealScreen />
      <AddBanana />
      <DraftProbe />
    </>,
  );
  await fireEvent.press(await screen.findByText('add a banana'));
  expect(await tryToLeave()).toBe(true);
  expect(alert).toHaveBeenCalledWith(
    'Discard this meal?',
    "The photo and the foods you added won't be kept.",
    expect.any(Array),
  );
  await pressAlertButton('Discard');
  expect(photo('p1.jpg').exists).toBe(false);
  expect(screen.getByText('draft: empty')).toBeOnTheScreen();
  alert.mockRestore();
});

test('Keep editing keeps the photo meal as it was', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderFood(<PhotoMealScreen />);
  await screen.findByText('Log meal');
  await tryToLeave();
  await pressAlertButton('Keep editing');
  expect(photo('p1.jpg').exists).toBe(true);
  alert.mockRestore();
});

test('retaking deletes the old photo and shows the new one', async () => {
  jest.mocked(pickPhoto).mockResolvedValue({ status: 'picked', name: 'p2.jpg' });
  await renderFood(<PhotoMealScreen />);
  await fireEvent.press(await screen.findByText('Retake'));
  await fireEvent.press(screen.getByText('Take a photo'));
  expect(photo('p1.jpg').exists).toBe(false);
  expect(JSON.stringify(screen.getByTestId('photo-header').props.source)).toContain('photos/p2.jpg');
});

test('Just meals shows no calories', async () => {
  await renderFood(
    <>
      <PhotoMealScreen />
      <AddBanana />
    </>,
    { overrides: { showFirst: 'meals' } },
  );
  await fireEvent.press(await screen.findByText('add a banana'));
  expect(screen.queryByText(/kcal/)).toBeNull();
  expect(useNavigation).toHaveBeenCalled();
});

test('a photo meal can be saved to my meals as it is logged', async () => {
  const { db } = await renderFood(
    <>
      <PhotoMealScreen />
      <AddBanana />
    </>,
  );
  await fireEvent.press(await screen.findByText('add a banana'));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Save to my meals' }));
  await fireEvent.press(screen.getByText('Log meal'));
  const [saved] = await listSavedMeals(db);
  expect(saved).toMatchObject({ name: slot(), photoUri: 'p1.jpg', makes: 1 });
  expect(saved.items.map((i) => i.name)).toEqual(['Banana']);
  expect(await getDay(db, today())).toHaveLength(1);
});

test('a photo meal saved at half a portion saves the half that was eaten', async () => {
  const { db } = await renderFood(
    <>
      <PhotoMealScreen />
      <AddBanana />
    </>,
  );
  await fireEvent.press(await screen.findByText('add a banana'));
  await fireEvent.press(screen.getByLabelText('Half'));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Save to my meals' }));
  await fireEvent.press(screen.getByText('Log meal'));
  const [saved] = await listSavedMeals(db);
  expect(perServing(saved).calories).toBeCloseTo(61);
});

test('after Retake, a redraw at a new text size keeps the new photo', async () => {
  // Picking copies the photo into the app's photos, as the real picker does.
  jest.mocked(pickPhoto).mockImplementation(async () => {
    if (!photo('p2.jpg').exists) photo('p2.jpg').create();
    return { status: 'picked', name: 'p2.jpg' };
  });
  // The route's params change as the app's would.
  jest.mocked(router.setParams).mockImplementation((changes) => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ photo: 'p1.jpg', ...(changes as object) } as never);
  });
  await renderFood(
    <RemountOnTextSize>
      <PhotoMealScreen />
    </RemountOnTextSize>,
  );
  await fireEvent.press(await screen.findByText('Retake'));
  await fireEvent.press(screen.getByText('Take a photo'));
  const window = Dimensions.get('window');
  await act(async () => Dimensions.set({ window: { ...window, fontScale: 1.353 } }));
  expect(JSON.stringify(screen.getByTestId('photo-header').props.source)).toContain('photos/p2.jpg');
  // The redraw isn't leaving: the photo stays on the phone.
  expect(photo('p2.jpg').exists).toBe(true);
  await act(async () => Dimensions.set({ window }));
});
