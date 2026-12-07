/// <reference types="node" />
import { act, renderHook } from '@testing-library/react-native';
import { DatabaseSync } from 'node:sqlite';
import type { ReactNode } from 'react';

import { wrapSqlite } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { writeFoodsDb } from '../../../../scripts/foods/build';

import { FoodsContext } from './context';
import { FIXTURE_FOODS } from './fixtures';
import { useFood, useFoodSearch } from './hooks';

function foodsDb() {
  const sqlite = new DatabaseSync(':memory:');
  writeFoodsDb(sqlite, FIXTURE_FOODS, { version: 'test' });
  return wrapSqlite(sqlite);
}

function withFoods(db: Db | null) {
  return function Foods({ children }: { children: ReactNode }) {
    return <FoodsContext value={db}>{children}</FoodsContext>;
  };
}

afterEach(() => jest.useRealTimers());

test('searching settles on the hits for what was typed', async () => {
  jest.useFakeTimers();
  const { result } = await renderHook(() => useFoodSearch('banana'), { wrapper: withFoods(foodsDb()) });
  expect(result.current.status).toBe('searching');
  await act(async () => {
    jest.advanceTimersByTime(150);
  });
  expect(result.current.status).toBe('done');
  expect(result.current.hits[0].name).toBe('Banana');
});

test('a slow older search never replaces a newer one', async () => {
  jest.useFakeTimers();
  const db = foodsDb();
  let releaseEgg = () => {};
  const slow: Db = {
    ...db,
    getAllAsync: async (sql, ...params) => {
      const rows = await db.getAllAsync(sql, ...params);
      if (String(params[0]).includes('egg')) await new Promise<void>((r) => (releaseEgg = r));
      return rows as never;
    },
  };
  const { result, rerender } = await renderHook(({ query }: { query: string }) => useFoodSearch(query), {
    initialProps: { query: 'egg' },
    wrapper: withFoods(slow),
  });
  await act(async () => {
    jest.advanceTimersByTime(150);
  });
  await rerender({ query: 'banana' });
  await act(async () => {
    jest.advanceTimersByTime(150);
  });
  await act(async () => releaseEgg());
  expect(result.current.status).toBe('done');
  expect(result.current.hits[0].name).toBe('Banana');
});

test("unavailable when the food database didn't open", async () => {
  const { result } = await renderHook(() => useFoodSearch('egg'), { wrapper: withFoods(null) });
  expect(result.current).toEqual({ hits: [], status: 'unavailable' });
});

test('nothing typed is idle', async () => {
  const { result } = await renderHook(() => useFoodSearch('  '), { wrapper: withFoods(foodsDb()) });
  expect(result.current).toEqual({ hits: [], status: 'idle' });
});

test('useFood loads a food, or null for one that isn’t there', async () => {
  const db = foodsDb();
  const { result } = await renderHook(() => useFood('1004'), { wrapper: withFoods(db) });
  await act(async () => {});
  expect(result.current?.name).toBe('Banana');
  const missing = await renderHook(() => useFood('nope'), { wrapper: withFoods(db) });
  await act(async () => {});
  expect(missing.result.current).toBeNull();
});

test("a search the database can't answer says unavailable, not no match", async () => {
  jest.useFakeTimers();
  const broken: Db = { ...foodsDb(), getAllAsync: () => Promise.reject(new Error('file is not a database')) };
  const { result } = await renderHook(() => useFoodSearch('egg'), { wrapper: withFoods(broken) });
  await act(async () => {
    jest.advanceTimersByTime(150);
  });
  expect(result.current).toEqual({ hits: [], status: 'unavailable' });
});
