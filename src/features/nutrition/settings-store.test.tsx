import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { loadAnswers, saveAnswers } from '@/features/onboarding/saved-answers';
import { DbContext } from '@/lib/db/context';
import { getJson } from '@/lib/db/kv';
import { migrate } from '@/lib/db/migrate';
import { createTestDb } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { OVERRIDES_KEY } from './settings';
import { NutritionSettingsProvider, useNutritionSettings, useShowCalories } from './settings-store';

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
