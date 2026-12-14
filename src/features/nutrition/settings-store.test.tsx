import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { loadAnswers, saveAnswers } from '@/features/onboarding/saved-answers';
import { DbContext } from '@/lib/db/context';
import { getJson, setJson } from '@/lib/db/kv';
import { migrate } from '@/lib/db/migrate';
import { createTestDb } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { OVERRIDES_KEY, PREFS_KEY, type Prefs } from './settings';
import { NutritionSettingsProvider, useNutritionSettings, useShowCalories } from './settings-store';
import { failing, readsFailUntilRecovered } from './test-utils';

function Probe() {
  const store = useNutritionSettings();
  const showCalories = useShowCalories();
  return (
    <>
      <Text>{`mode ${store.settings.mode}`}</Text>
      <Text>{showCalories ? 'calories shown' : 'calories hidden'}</Text>
      <Pressable
        onPress={() => store.saveAnswers({ ...DEFAULT_ANSWERS, aboutDone: true, goal: 'Get stronger' })}>
        <Text>pick stronger</Text>
      </Pressable>
      <Pressable onPress={() => store.saveOverrides({ showFirst: 'meals' })}>
        <Text>just meals</Text>
      </Pressable>
    </>
  );
}

async function renderWith(db: Db) {
  await render(
    <DbContext value={db}>
      <NutritionSettingsProvider>
        <Probe />
      </NutritionSettingsProvider>
    </DbContext>,
  );
}

async function freshDb() {
  const db = await createTestDb();
  await migrate(db);
  return db;
}

test('settings load from the database', async () => {
  const db = await freshDb();
  await saveAnswers(db, { ...DEFAULT_ANSWERS, aboutDone: true, goal: 'Lose some fat' });
  await renderWith(db);
  expect(await screen.findByText('mode calories')).toBeOnTheScreen();
  expect(screen.getByText('calories shown')).toBeOnTheScreen();
});

test('saving answers updates settings and the database', async () => {
  const db = await freshDb();
  await renderWith(db);
  await fireEvent.press(await screen.findByText('pick stronger'));
  expect(await screen.findByText('mode protein')).toBeOnTheScreen();
  expect((await loadAnswers(db))?.goal).toBe('Get stronger');
});

test('overrides are saved and switch the mode', async () => {
  const db = await freshDb();
  await renderWith(db);
  await fireEvent.press(await screen.findByText('just meals'));
  expect(await screen.findByText('mode meals')).toBeOnTheScreen();
  expect(screen.getByText('calories hidden')).toBeOnTheScreen();
  expect(await getJson(db, OVERRIDES_KEY)).toEqual({ showFirst: 'meals' });
});

const VEGAN: Prefs = { diet: ['Vegan'], avoid: ['Nuts', 'Soy'] };

/** Goal & diet's save, and what came of it. */
function GoalProbe() {
  const store = useNutritionSettings();
  const [failed, setFailed] = useState(false);
  const { settings, prefs } = store;
  return (
    <>
      <Text>{`mode ${settings.mode}`}</Text>
      <Text>{`goal ${settings.goal}`}</Text>
      <Text>{`calories ${settings.targets?.calories ?? 'none'}`}</Text>
      <Text>{`details ${settings.hasDetails}`}</Text>
      <Text>{`diet ${prefs.diet.join(',') || 'none'} avoid ${prefs.avoid.join(',') || 'none'}`}</Text>
      {failed ? <Text>save failed</Text> : null}
      <Pressable
        onPress={() =>
          store
            .saveGoalAndDiet({ goal: 'Lose some fat', overrides: { targets: { calories: 2100 } }, prefs: VEGAN })
            .catch(() => setFailed(true))
        }>
        <Text>save goal and diet</Text>
      </Pressable>
      <Pressable
        onPress={() =>
          store
            .saveAnswers({ ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, goal: 'Lose some fat' })
            .catch(() => setFailed(true))
        }>
        <Text>save answers</Text>
      </Pressable>
    </>
  );
}

async function renderGoal(db: Db) {
  await render(
    <DbContext value={db}>
      <NutritionSettingsProvider>
        <GoalProbe />
      </NutritionSettingsProvider>
    </DbContext>,
  );
}

test('saving goal and diet changes the settings and stays after a restart', async () => {
  const db = await freshDb();
  await saveAnswers(db, { ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, goal: 'Get stronger' });
  await renderGoal(db);
  expect(await screen.findByText('mode protein')).toBeOnTheScreen();
  expect(screen.getByText('diet none avoid none')).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('save goal and diet'));
  expect(await screen.findByText('mode calories')).toBeOnTheScreen();
  expect(screen.getByText('calories 2100')).toBeOnTheScreen();
  expect(screen.getByText('diet Vegan avoid Nuts,Soy')).toBeOnTheScreen();

  await renderGoal(db);
  expect(await screen.findByText('goal Lose some fat')).toBeOnTheScreen();
  expect(screen.getByText('calories 2100')).toBeOnTheScreen();
  expect(screen.getByText('diet Vegan avoid Nuts,Soy')).toBeOnTheScreen();
  // Saving the goal keeps the rest of the onboarding answers.
  expect(await loadAnswers(db)).toMatchObject({ sex: 'Male', aboutDone: true, goal: 'Lose some fat' });
});

test('a goal saved without onboarding answers starts from the defaults', async () => {
  const db = await freshDb();
  await renderGoal(db);
  await fireEvent.press(await screen.findByText('save goal and diet'));
  expect(await screen.findByText('goal Lose some fat')).toBeOnTheScreen();
  expect(screen.getByText('details false')).toBeOnTheScreen();
  expect(await loadAnswers(db)).toEqual({ ...DEFAULT_ANSWERS, goal: 'Lose some fat' });
});

test('a failed save rejects and changes nothing', async () => {
  const db = await freshDb();
  await saveAnswers(db, { ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, goal: 'Get stronger' });
  await renderGoal(failing(db, 'writes'));
  await fireEvent.press(await screen.findByText('save goal and diet'));
  expect(await screen.findByText('save failed')).toBeOnTheScreen();
  expect(screen.getByText('mode protein')).toBeOnTheScreen();
  expect(screen.getByText('goal Get stronger')).toBeOnTheScreen();
  expect(screen.getByText('diet none avoid none')).toBeOnTheScreen();
  expect(await getJson(db, OVERRIDES_KEY)).toBeNull();
});

test('a failed answers save rejects and leaves the settings as they were', async () => {
  const db = await freshDb();
  await saveAnswers(db, { ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, goal: 'Get stronger' });
  await renderGoal(failing(db, 'writes'));
  await fireEvent.press(await screen.findByText('save answers'));
  expect(await screen.findByText('save failed')).toBeOnTheScreen();
  expect(screen.getByText('goal Get stronger')).toBeOnTheScreen();
});

test("prefs from a newer version load without values this one doesn't know", async () => {
  const db = await freshDb();
  await setJson(db, PREFS_KEY, { diet: ['Vegan', 'Keto'], avoid: ['Nuts', 'Wheat'], extra: true });
  await renderGoal(db);
  expect(await screen.findByText('diet Vegan avoid Nuts')).toBeOnTheScreen();
});

test('a save after a failed startup read keeps the onboarding answers', async () => {
  const db = await freshDb();
  await saveAnswers(db, { ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, goal: 'Get stronger', age: 40 });
  const { db: flaky, recover } = readsFailUntilRecovered(db);
  await renderGoal(flaky);
  // The read failed, so nothing saved is known yet.
  expect(await screen.findByText('goal null')).toBeOnTheScreen();
  recover();
  await fireEvent.press(screen.getByText('save goal and diet'));
  expect(await screen.findByText('goal Lose some fat')).toBeOnTheScreen();
  expect(await loadAnswers(db)).toMatchObject({ sex: 'Male', aboutDone: true, age: 40, goal: 'Lose some fat' });
});

test('overrides from another version load without what this one does not know', async () => {
  const db = await freshDb();
  await saveAnswers(db, { ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, goal: 'Get stronger' });
  await setJson(db, OVERRIDES_KEY, { showFirst: 'party', targets: { calories: 'lots' } });
  await renderGoal(db);
  expect(await screen.findByText('mode protein')).toBeOnTheScreen();
  expect(screen.queryByText('calories lots')).toBeNull();
});

test('a save that fails partway leaves nothing half-written', async () => {
  const db = await freshDb();
  await saveAnswers(db, { ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, goal: 'Get stronger' });
  // The third write of the save (the prefs) fails, after the answers and overrides were written.
  let writes = 0;
  const flaky: Db = {
    ...db,
    runAsync: (sql, ...params) => (++writes === 3 ? Promise.reject(new Error('disk I/O error')) : db.runAsync(sql, ...params)),
    withTransactionAsync: (task) => db.withTransactionAsync(task),
    execAsync: (sql) => db.execAsync(sql),
    getAllAsync: (sql, ...params) => db.getAllAsync(sql, ...params),
    getFirstAsync: (sql, ...params) => db.getFirstAsync(sql, ...params),
  };
  await renderGoal(flaky);
  await fireEvent.press(await screen.findByText('save goal and diet'));
  expect(await screen.findByText('save failed')).toBeOnTheScreen();
  expect((await loadAnswers(db))?.goal).toBe('Get stronger');
  expect(await getJson(db, OVERRIDES_KEY)).toBeNull();
});

/** Form check's Something hurts: go easy on an area from now on. */
function LimitProbe() {
  const store = useNutritionSettings();
  const [outcome, setOutcome] = useState('');
  return (
    <>
      <Text>{`limits ${store.answers?.limits.join(',') || 'none'}`}</Text>
      {outcome ? <Text>{outcome}</Text> : null}
      <Pressable onPress={() => store.addLimit('Wrists').then(() => setOutcome('added'), () => setOutcome('add failed'))}>
        <Text>go easy on wrists</Text>
      </Pressable>
    </>
  );
}

async function renderLimit(db: Db) {
  await render(
    <DbContext value={db}>
      <NutritionSettingsProvider>
        <LimitProbe />
      </NutritionSettingsProvider>
    </DbContext>,
  );
}

test('adding an area to go easy on replaces Nothing and keeps the other answers', async () => {
  const db = await freshDb();
  await saveAnswers(db, { ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, goal: 'Get stronger', limits: ['Nothing'] });
  await renderLimit(db);
  await fireEvent.press(await screen.findByText('go easy on wrists'));
  expect(await screen.findByText('limits Wrists')).toBeOnTheScreen();
  expect(await loadAnswers(db)).toEqual({ ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, goal: 'Get stronger', limits: ['Wrists'] });
});

test('an area already there is not saved again', async () => {
  const db = await freshDb();
  await saveAnswers(db, { ...DEFAULT_ANSWERS, aboutDone: true, limits: ['Knees', 'Wrists'] });
  // Any write would fail, so this only resolves if nothing is written.
  await renderLimit(failing(db, 'writes'));
  await fireEvent.press(await screen.findByText('go easy on wrists'));
  expect(await screen.findByText('added')).toBeOnTheScreen();
  expect(screen.getByText('limits Knees,Wrists')).toBeOnTheScreen();
});

test('an area added with no saved answers starts from the defaults', async () => {
  const db = await freshDb();
  await renderLimit(db);
  await fireEvent.press(await screen.findByText('go easy on wrists'));
  expect(await screen.findByText('limits Wrists')).toBeOnTheScreen();
  expect(await loadAnswers(db)).toEqual({ ...DEFAULT_ANSWERS, limits: ['Wrists'] });
});

test('an area added after a failed startup read keeps the onboarding answers', async () => {
  const db = await freshDb();
  await saveAnswers(db, { ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, goal: 'Get stronger', age: 40, limits: ['Knees'] });
  const { db: flaky, recover } = readsFailUntilRecovered(db);
  await renderLimit(flaky);
  // The read failed, so nothing saved is known yet.
  expect(await screen.findByText('limits none')).toBeOnTheScreen();
  recover();
  await fireEvent.press(screen.getByText('go easy on wrists'));
  expect(await screen.findByText('limits Knees,Wrists')).toBeOnTheScreen();
  expect(await loadAnswers(db)).toMatchObject({ sex: 'Male', aboutDone: true, goal: 'Get stronger', age: 40, limits: ['Knees', 'Wrists'] });
});

function DaysProbe() {
  const store = useNutritionSettings();
  return (
    <>
      <Text>{`days ${store.answers?.days.join(',') ?? 'none'}`}</Text>
      <Pressable onPress={() => store.saveDays([2, 4])}>
        <Text>train tue thu</Text>
      </Pressable>
    </>
  );
}

test('days saved after a failed startup read keep the onboarding answers', async () => {
  const db = await freshDb();
  await saveAnswers(db, { ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, goal: 'Get stronger', place: 'Gym', limits: ['Knees'] });
  const { db: flaky, recover } = readsFailUntilRecovered(db);
  await render(
    <DbContext value={flaky}>
      <NutritionSettingsProvider>
        <DaysProbe />
      </NutritionSettingsProvider>
    </DbContext>,
  );
  expect(await screen.findByText('days none')).toBeOnTheScreen();
  recover();
  await fireEvent.press(screen.getByText('train tue thu'));
  expect(await screen.findByText('days 2,4')).toBeOnTheScreen();
  expect(await loadAnswers(db)).toMatchObject({ goal: 'Get stronger', place: 'Gym', limits: ['Knees'], days: [2, 4] });
});
