/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import { DatabaseSync } from 'node:sqlite';
import { Alert } from 'react-native';
import { useEffect, useEffectEvent, type ReactElement } from 'react';

import { DEFAULT_ANSWERS, type Answers } from '@/features/onboarding/answers';
import { saveAnswers } from '@/features/onboarding/saved-answers';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { migrate } from '@/lib/db/migrate';
import { serialized } from '@/lib/db/serial';
import { createTestDb, wrapSqlite } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { writeFoodsDb, type FoodRecord } from '../../../scripts/foods/build';

import { FoodsContext } from './foods/context';
import { FIXTURE_FOODS } from './foods/fixtures';
import { addEntry } from './log/repo';
import { MealDraftProvider } from './photos/meal-draft';
import { FoodLogProvider } from './log/store';
import type { NewEntry, NewItem } from './log/types';
import { OVERRIDES_KEY, type Overrides } from './settings';
import { NutritionSettingsProvider } from './settings-store';
import { TEXT_GROWTH } from './styles';

type FoodSetup = {
  /** Onboarding answers to start with, over the defaults; null for none saved. */
  answers?: Partial<Answers> | null;
  overrides?: Overrides;
  seed?: NewEntry[];
};

/** A read-only food database holding `foods`, like the one the app ships with. */
export function foodsDb(foods: FoodRecord[] = FIXTURE_FOODS): Db {
  const sqlite = new DatabaseSync(':memory:');
  writeFoodsDb(sqlite, foods, { version: 'test' });
  return wrapSqlite(sqlite);
}

/** The food database the app ships with, read-only. */
export function shippedFoodsDb(): Db {
  return wrapSqlite(new DatabaseSync('assets/foods/foods-fdc-2024-2.db', { readOnly: true }));
}

/** A fresh test database, set up as given, ready to hand to `wrapFood`. */
export async function foodDb({ answers = { goal: 'Get stronger' }, overrides, seed = [] }: FoodSetup = {}) {
  const db = await createTestDb();
  await migrate(db);
  if (answers) await saveAnswers(db, { ...DEFAULT_ANSWERS, sex: 'Male', aboutDone: true, ...answers });
  if (overrides) await setJson(db, OVERRIDES_KEY, overrides);
  for (const entry of seed) await addEntry(db, entry);
  return db;
}

type RenderSetup = FoodSetup & {
  db?: Db;
  /**
   * The food database: fixture foods by default, 'real' for the one the app ships with (recipes
   * need its foods), or 'unavailable' as if it didn't open.
   */
  foods?: FoodRecord[] | 'real' | 'unavailable';
};

/** Renders `ui` with Food's databases (fresh ones, or `db`), settings and log around it. */
export async function renderFood(ui: ReactElement, { db: given, foods, ...setup }: RenderSetup = {}) {
  const db = given ?? (await foodDb(setup));
  await render(
    // Transactions one at a time, as the app's DbProvider does.
    <DbContext value={serialized(db)}>
      <NutritionSettingsProvider>
        <FoodLogProvider>
          <FoodsContext value={foods === 'unavailable' ? null : foods === 'real' ? shippedFoodsDb() : foodsDb(foods)}>
            <MealDraftProvider>{ui}</MealDraftProvider>
          </FoodsContext>
        </FoodLogProvider>
      </NutritionSettingsProvider>
    </DbContext>,
  );
  return { db };
}

/** A food with just calories and protein, as Quick add makes. */
export function quickItem(name: string, calories: number, protein = 0): NewItem {
  return {
    foodId: null,
    name,
    grams: null,
    amountLabel: null,
    per100g: null,
    nutrients: { calories, protein, carbs: 0, fat: 0 },
    fruitVegGrams: 0,
    extra: false,
  };
}

/** A logged meal on 7 December 2026 with the given items. */
export function mealOn(name: string, items: NewItem[], changes: Partial<NewEntry> = {}): NewEntry {
  return {
    day: '2026-12-07',
    slot: 'lunch',
    time: '12:40',
    name,
    photoUri: null,
    savedMealId: null,
    servings: null,
    portion: 1,
    items,
    ...changes,
  };
}

/** The same database, with reads or writes failing, for showing what people see when that happens. */
export function failing(db: Db, what: 'reads' | 'writes'): Db {
  const broken = () => Promise.reject(new Error('disk I/O error'));
  return {
    execAsync: (sql) => db.execAsync(sql),
    runAsync: what === 'writes' ? broken : (sql, ...params) => db.runAsync(sql, ...params),
    getAllAsync: what === 'reads' ? broken : (sql, ...params) => db.getAllAsync(sql, ...params),
    getFirstAsync: what === 'reads' ? broken : (sql, ...params) => db.getFirstAsync(sql, ...params),
    withTransactionAsync: what === 'writes' ? broken : (task) => db.withTransactionAsync(task),
  };
}

/** The same database with only its `n`th transaction failing (from 1): a save that half works. */
export function failingTransaction(db: Db, n: number): Db {
  let count = 0;
  return {
    execAsync: (sql) => db.execAsync(sql),
    runAsync: (sql, ...params) => db.runAsync(sql, ...params),
    getAllAsync: (sql, ...params) => db.getAllAsync(sql, ...params),
    getFirstAsync: (sql, ...params) => db.getFirstAsync(sql, ...params),
    withTransactionAsync: (task) =>
      ++count === n ? Promise.reject(new Error('disk I/O error')) : db.withTransactionAsync(task),
  };
}

/** The same database with writes held until `open()`: for leaving a screen while it saves. */
export function slowWrites(db: Db) {
  let open = () => {};
  const gate = new Promise<void>((resolve) => (open = resolve));
  const slow: Db = {
    execAsync: (sql) => db.execAsync(sql),
    runAsync: async (sql, ...params) => {
      await gate;
      return db.runAsync(sql, ...params);
    },
    getAllAsync: (sql, ...params) => db.getAllAsync(sql, ...params),
    getFirstAsync: (sql, ...params) => db.getFirstAsync(sql, ...params),
    withTransactionAsync: async (task) => {
      await gate;
      return db.withTransactionAsync(task);
    },
  };
  return { db: slow, open: () => open() };
}

/** The same database with reads of `table` held until `open()`: a slow part of a screen. */
export function slowReads(db: Db, table: string) {
  let open = () => {};
  const gate = new Promise<void>((resolve) => (open = resolve));
  const held = (sql: string) => new RegExp(`\\b${table}\\b`).test(sql);
  const slow: Db = {
    execAsync: (sql) => db.execAsync(sql),
    runAsync: (sql, ...params) => db.runAsync(sql, ...params),
    getAllAsync: async (sql, ...params) => {
      if (held(sql)) await gate;
      return db.getAllAsync(sql, ...params);
    },
    getFirstAsync: async (sql, ...params) => {
      if (held(sql)) await gate;
      return db.getFirstAsync(sql, ...params);
    },
    withTransactionAsync: (task) => db.withTransactionAsync(task),
  };
  return { db: slow, open: () => open() };
}

/**
 * The same database with reads failing until `recover()`: a startup read that failed. With
 * `table`, only reads of that table fail.
 */
export function readsFailUntilRecovered(db: Db, table?: string) {
  let failing = true;
  const fails = (sql: string) => failing && (!table || new RegExp(`\\b${table}\\b`).test(sql));
  const broken = () => Promise.reject(new Error('disk I/O error'));
  const flaky: Db = {
    execAsync: (sql) => db.execAsync(sql),
    runAsync: (sql, ...params) => db.runAsync(sql, ...params),
    getAllAsync: (sql, ...params) => (fails(sql) ? broken() : db.getAllAsync(sql, ...params)),
    getFirstAsync: (sql, ...params) => (fails(sql) ? broken() : db.getFirstAsync(sql, ...params)),
    withTransactionAsync: (task) => db.withTransactionAsync(task),
  };
  return { db: flaky, recover: () => (failing = false) };
}

/** Food's own text on screen that can grow without limit with the phone's text size. */
export function uncappedText(ignore: string[] = []) {
  type Node = string | { children: Node[] };
  const textOf = (node: Node): string =>
    typeof node === 'string' ? node : node.children.map(textOf).join('');
  return screen.container
    .queryAll((node) => node.type === 'Text' && node.props.maxFontSizeMultiplier !== TEXT_GROWTH)
    .map(textOf)
    .filter((text) => text && !ignore.includes(text));
}

/** What a screen hears as it's about to go; stopping it is how a screen asks first. */
type LeaveEvent = { preventDefault: () => void; data: { action: { type: string } } };
type Listener = (event: LeaveEvent) => void;

/**
 * The navigation a screen gets in these tests (mock expo-router's `useNavigation` to return
 * it): every listener it adds, and what it was told to do.
 */
export const testNavigation = {
  listeners: new Map<string, Set<Listener>>(),
  addListener(event: string, listener: Listener) {
    const set = testNavigation.listeners.get(event) ?? new Set<Listener>();
    set.add(listener);
    testNavigation.listeners.set(event, set);
    return () => {
      set.delete(listener);
    };
  },
  dispatch: jest.fn(),
};

/** Leaves the screen as Back would. True when the screen stopped it to ask first. */
export async function tryToLeave() {
  let stopped = false;
  const event: LeaveEvent = {
    preventDefault: () => {
      stopped = true;
    },
    data: { action: { type: 'GO_BACK' } },
  };
  await act(async () => {
    for (const listener of [...(testNavigation.listeners.get('beforeRemove') ?? [])]) listener(event);
  });
  return stopped;
}

/**
 * Stands in for react-navigation's `usePreventRemove`, which needs a real navigator (the guard
 * itself is tested against one in leave-guard.test). Mock 'expo-router/react-navigation' with it.
 */
export function usePreventRemoveStandIn(
  prevent: boolean,
  callback: (options: { data: LeaveEvent['data'] }) => void,
) {
  const onLeave = useEffectEvent((event: LeaveEvent) => {
    if (!prevent) return;
    event.preventDefault();
    callback({ data: event.data });
  });
  useEffect(() => testNavigation.addListener('beforeRemove', (event) => onLeave(event)), []);
}

/** Taps `text` on the last alert shown. Alert.alert must be spied on. */
export async function pressAlertButton(text: string) {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
  await act(async () => buttons.find((button) => button.text === text)?.onPress?.());
}
