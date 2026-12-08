import { act, fireEvent, screen } from '@testing-library/react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import 'react-native-gesture-handler/jestSetup';
import { Alert, Pressable, Text } from 'react-native';

import type { Db } from '@/lib/db/types';

import { slotFor, SLOT_LABELS, today } from '../log/dates';
import { addEntry, getDay } from '../log/repo';
import { useMealDraft } from '../photos/meal-draft';
import { failing, failingTransaction, foodDb, pressAlertButton, quickItem, renderFood, tryToLeave } from '../test-utils';
import { pickPhoto } from '../photos/photos';

import MealEditorScreen from './meal-editor-screen';
import { entryForSavedMeal, getSavedMeal, listSavedMeals, saveSavedMeal } from './saved-meals';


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
  useNavigation: () => jest.requireActual<typeof import('../test-utils')>('../test-utils').testNavigation,
  useNavigationContainerRef: () => jest.requireActual<typeof import('../test-utils')>('../test-utils').testNavigation,
}));
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (prevent: boolean, callback: (options: unknown) => void) =>
    jest.requireActual<typeof import('../test-utils')>('../test-utils').usePreventRemoveStandIn(prevent, callback),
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

/** Stands in for Search adding ingredients to the meal being made. */
function AddIngredients() {
  const draft = useMealDraft();
  return (
    <Pressable
      onPress={() => {
        draft.add(quickItem('Ground turkey', 900, 120));
        draft.add(quickItem('Kidney beans', 600, 40));
      }}>
      <Text>add ingredients</Text>
    </Pressable>
  );
}

const alsoLog = () => `Also log 1 serving for ${SLOT_LABELS[slotFor(new Date())].toLowerCase()}`;
const chili = {
  name: 'My turkey chili',
  photoUri: null,
  makes: 4,
  items: [quickItem('Ground turkey', 900, 120), quickItem('Kidney beans', 980, 48)],
};

async function openNew(db?: Db) {
  const rendered = await renderFood(
    <>
      <MealEditorScreen />
      <AddIngredients />
    </>,
    { db },
  );
  await screen.findByText('New meal');
  return rendered;
}

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  jest.mocked(router.dismissTo).mockClear();
  jest.mocked(router.back).mockClear();
});

test('a new meal with a name and ingredients saves, and logs a serving for now', async () => {
  const { db } = await openNew();
  await fireEvent.press(screen.getByText('add ingredients'));
  await fireEvent.changeText(screen.getByLabelText('Meal name'), 'My turkey chili');
  for (let i = 0; i < 3; i++) await fireEvent.press(screen.getByLabelText('More servings'));
  expect(screen.getByText('4 servings')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Save meal'));
  const [saved] = await listSavedMeals(db);
  expect(saved).toMatchObject({ name: 'My turkey chili', makes: 4 });
  expect(saved.items.map((i) => i.name)).toEqual(['Ground turkey', 'Kidney beans']);
  const [logged] = await getDay(db, today());
  expect(logged).toMatchObject({ name: 'My turkey chili', savedMealId: saved.id, servings: 1 });
  expect(router.dismissTo).toHaveBeenCalledWith('/food');
});

test('unchecking also-log only saves the meal', async () => {
  const { db } = await openNew();
  await fireEvent.press(screen.getByText('add ingredients'));
  await fireEvent.changeText(screen.getByLabelText('Meal name'), 'Chili');
  await fireEvent.press(screen.getByRole('checkbox', { name: alsoLog() }));
  await fireEvent.press(screen.getByText('Save meal'));
  expect(await listSavedMeals(db)).toHaveLength(1);
  expect(await getDay(db, today())).toEqual([]);
});

test('Save stays off without a name or an ingredient', async () => {
  await openNew();
  const save = () => screen.getByRole('button', { name: 'Save meal' });
  expect(save()).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Meal name'), 'Chili');
  expect(save()).toBeDisabled();
  await fireEvent.press(screen.getByText('add ingredients'));
  expect(save()).toBeEnabled();
  await fireEvent.changeText(screen.getByLabelText('Meal name'), '  ');
  expect(save()).toBeDisabled();
});

test('makes changes the per-serving numbers, and never goes below 1', async () => {
  await openNew();
  await fireEvent.press(screen.getByText('add ingredients'));
  expect(screen.getByText('1,500 kcal')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('More servings'));
  expect(screen.getByText('750 kcal')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Fewer servings'));
  await fireEvent.press(screen.getByLabelText('Fewer servings'));
  expect(screen.getByText('1 serving')).toBeOnTheScreen();
});

test('editing loads the meal and saves changes', async () => {
  const db = await foodDb();
  const saved = await saveSavedMeal(db, chili);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: saved.id });
  await renderFood(<MealEditorScreen />, { db });
  expect(await screen.findByDisplayValue('My turkey chili')).toBeOnTheScreen();
  expect(screen.getByText('Edit meal')).toBeOnTheScreen();
  expect(screen.getByText('Kidney beans')).toBeOnTheScreen();
  expect(screen.getByText('4 servings')).toBeOnTheScreen();
  expect(screen.queryByRole('checkbox')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Meal name'), 'Turkey chili');
  await fireEvent.press(screen.getByText('Save changes'));
  expect((await getSavedMeal(db, saved.id))?.name).toBe('Turkey chili');
  expect(router.back).toHaveBeenCalled();
});

test('deleting asks first, then the meal is gone and past logs stay', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const db = await foodDb();
  const saved = await saveSavedMeal(db, chili);
  await addEntry(db, entryForSavedMeal(saved, 1, { day: today(), slot: 'dinner', time: '18:30' }));
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: saved.id });
  await renderFood(<MealEditorScreen />, { db });
  await fireEvent.press(await screen.findByText('Delete this meal'));
  expect(alert).toHaveBeenCalledWith('Delete My turkey chili?', "Meals you've logged stay.", expect.any(Array));
  const remove = alert.mock.calls[0][2]!.find((b) => b.style === 'destructive')!;
  await act(async () => remove.onPress!());
  expect(await getSavedMeal(db, saved.id)).toBeNull();
  expect((await getDay(db, today())).map((e) => e.name)).toEqual(['My turkey chili']);
  alert.mockRestore();
});

const photoFile = (name: string) => new File(new Directory(Paths.document, 'photos'), name);

/** A new meal with a photo, saved against a database whose log write (the second transaction) fails. */
async function saveWithFailingLog() {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  photoFile('m1.jpg').create();
  jest.mocked(pickPhoto).mockResolvedValue({ status: 'picked', name: 'm1.jpg' });
  const base = await foodDb();
  await openNew(failingTransaction(base, 2));
  await fireEvent.changeText(screen.getByLabelText('Meal name'), 'My turkey chili');
  await fireEvent.press(screen.getByText('add ingredients'));
  await fireEvent.press(screen.getByLabelText('Change photo'));
  await fireEvent.press(screen.getByText('Choose from photos'));
  await fireEvent.press(screen.getByRole('button', { name: 'Save meal' }));
  expect(alert).toHaveBeenCalled();
  expect(await listSavedMeals(base)).toHaveLength(1);
  return base;
}

test('a retry after a failed log saves the meal once', async () => {
  const base = await saveWithFailingLog();
  await fireEvent.press(screen.getByRole('button', { name: 'Save meal' }));
  expect(await listSavedMeals(base)).toHaveLength(1);
  expect(await getDay(base, today())).toHaveLength(1);
  expect(router.dismissTo).toHaveBeenCalledWith('/food');
});

test('leaving after a failed log keeps the saved meal its photo', async () => {
  const base = await saveWithFailingLog();
  await tryToLeave();
  await pressAlertButton('Discard');
  expect(photoFile('m1.jpg').exists).toBe(true);
  expect((await listSavedMeals(base))[0].photoUri).toBe('m1.jpg');
});

test('the Makes steppers say when they can go no further', async () => {
  await openNew();
  expect(screen.getByRole('button', { name: 'Fewer servings' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'More servings' })).toBeEnabled();
  const db = await foodDb();
  const big = await saveSavedMeal(db, { ...chili, makes: 50 });
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: big.id });
  await renderFood(<MealEditorScreen />, { db });
  expect(await screen.findByRole('button', { name: 'More servings' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Fewer servings' })).toBeEnabled();
});

test("a saved meal that can't be read says Couldn't load", async () => {
  const db = await foodDb();
  const saved = await saveSavedMeal(db, chili);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: saved.id });
  await renderFood(<MealEditorScreen />, { db: failing(db, 'reads') });
  expect(await screen.findByText("Couldn't load this meal")).toBeOnTheScreen();
  expect(screen.queryByText("This meal isn't saved any more")).toBeNull();
});

test('a delete that fails says so and stays', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  alert.mockClear();
  const db = await foodDb();
  const saved = await saveSavedMeal(db, chili);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: saved.id });
  await renderFood(<MealEditorScreen />, { db: failing(db, 'writes') });
  await fireEvent.press(await screen.findByText('Delete this meal'));
  const remove = alert.mock.calls[0][2]!.find((b) => b.style === 'destructive')!;
  await act(async () => remove.onPress!());
  expect(alert).toHaveBeenLastCalledWith("Couldn't delete that", 'Check your phone has space, then try again.');
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(await getSavedMeal(db, saved.id)).not.toBeNull();
  alert.mockRestore();
});

test('Just meals shows no calories in the meal editor', async () => {
  const db = await foodDb({ overrides: { showFirst: 'meals' } });
  const saved = await saveSavedMeal(db, chili);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: saved.id });
  await renderFood(<MealEditorScreen />, { db });
  expect(await screen.findByDisplayValue('My turkey chili')).toBeOnTheScreen();
  expect(screen.queryByText(/kcal/)).toBeNull();
});

describe('leaving with changes', () => {
  let alert: jest.SpyInstance;
  beforeEach(() => (alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})));
  afterEach(() => alert.mockRestore());

  const openSaved = async () => {
    const db = await foodDb();
    const saved = await saveSavedMeal(db, chili);
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: saved.id });
    await renderFood(<MealEditorScreen />, { db });
    await screen.findByDisplayValue('My turkey chili');
    await screen.findByText('Kidney beans');
  };

  test('a new meal left untouched asks nothing', async () => {
    await openNew();
    expect(await tryToLeave()).toBe(false);
  });

  test('a new meal with a name asks before discarding it', async () => {
    await openNew();
    await fireEvent.changeText(screen.getByLabelText('Meal name'), 'Chili');
    expect(await tryToLeave()).toBe(true);
    expect(alert).toHaveBeenCalledWith('Discard this meal?', expect.any(String), expect.any(Array));
  });

  test('a saved meal left untouched asks nothing', async () => {
    await openSaved();
    expect(await tryToLeave()).toBe(false);
  });

  test('a saved meal changed asks; once saved, it leaves without asking', async () => {
    await openSaved();
    await fireEvent.changeText(screen.getByLabelText('Meal name'), 'Turkey chili');
    expect(await tryToLeave()).toBe(true);
    expect(alert).toHaveBeenCalledWith('Discard changes?', expect.any(String), expect.any(Array));
    alert.mockClear();
    await fireEvent.press(screen.getByText('Save changes'));
    await tryToLeave();
    expect(alert).not.toHaveBeenCalled();
  });
});
