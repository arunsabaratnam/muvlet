import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { READ_IDS, type ReadId } from './reads';
import { ForYouProvider, useForYou, type Day } from './store';

const monday: Day = { date: '2026-12-07', state: 'to-come', first: false };

function wrapper(initial: Parameters<typeof ForYouProvider>[0]['initial'] = {}) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <ForYouProvider initial={{ day: monday, ...initial }}>{children}</ForYouProvider>;
  };
}

async function renderStore(initial?: Parameters<typeof ForYouProvider>[0]['initial']) {
  return renderHook(() => useForYou(), { wrapper: wrapper(initial) });
}

test("today's read follows the day until it's opened", async () => {
  const { result } = await renderStore();
  expect(result.current.today).toEqual({ kind: 'read', id: 'first-session', done: false });

  await act(async () => result.current.setDay({ ...monday, state: 'done' }));
  expect(result.current.today).toEqual({ kind: 'read', id: 'sore-or-hurt', done: false });
});

test("opening a read from a coach's page leaves today's alone", async () => {
  const { result } = await renderStore();

  await act(async () => result.current.open('sleep'));
  await act(async () => result.current.markRead('sleep'));
  expect(result.current.today).toEqual({ kind: 'read', id: 'first-session', done: false });
  expect(result.current.isRead('sleep')).toBe(true);
});

test("reading today's read shows it done, and it stays for the day", async () => {
  const { result } = await renderStore();

  await act(async () => result.current.open('first-session'));
  await act(async () => result.current.markRead('first-session'));
  expect(result.current.today).toEqual({ kind: 'read', id: 'first-session', done: true });

  await act(async () => result.current.setDay({ ...monday, state: 'done' }));
  expect(result.current.today).toEqual({ kind: 'read', id: 'first-session', done: true });
});

test('caught up the day after everything is read', async () => {
  const read = Object.fromEntries(
    READ_IDS.filter((id) => id !== 'first-session').map((id) => [id, '2026-12-01']),
  ) as Partial<Record<ReadId, string>>;
  const { result } = await renderStore({ read });

  await act(async () => result.current.markRead('first-session'));
  expect(result.current.today).toEqual({ kind: 'read', id: 'first-session', done: true });

  await act(async () => result.current.setDay({ ...monday, date: '2026-12-08' }));
  expect(result.current.today).toEqual({ kind: 'caught-up', next: '2026-12-14' });
});

test('a question picks the next day\'s read', async () => {
  const { result } = await renderStore();

  await act(async () => result.current.queue('sleep'));
  expect(result.current.today).toMatchObject({ id: 'first-session' });

  await act(async () => result.current.setDay({ ...monday, date: '2026-12-08' }));
  expect(result.current.today).toMatchObject({ id: 'sleep' });
});

test("yesterday's coach steps aside the next day", async () => {
  const { result } = await renderStore();
  expect(result.current.today).toMatchObject({ id: 'first-session' });

  // Axel spoke on Monday without being read; on Tuesday Rex goes first.
  await act(async () => result.current.setDay({ ...monday, date: '2026-12-08' }));
  expect(result.current.today).toMatchObject({ id: 'how-heavy' });
});

test("each coach's progress, and what's saved", async () => {
  const { result } = await renderStore();
  expect(result.current.progress('axel')).toEqual({
    total: 3,
    done: 0,
    next: 'first-session',
    nextIsNew: false,
  });

  await act(async () => result.current.toggleSaved('protein'));
  await act(async () => result.current.toggleSaved('sleep'));
  expect(result.current.saved).toEqual(['sleep', 'protein']);
  expect(result.current.isSaved('protein')).toBe(true);

  await act(async () => result.current.toggleSaved('protein'));
  expect(result.current.saved).toEqual(['sleep']);
});
