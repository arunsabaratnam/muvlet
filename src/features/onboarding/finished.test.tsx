import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { DbContext } from '@/lib/db/context';
import { getJson } from '@/lib/db/kv';
import { migrate } from '@/lib/db/migrate';
import { createTestDb } from '@/lib/db/test-db';
import type { Db } from '@/lib/db/types';

import { FINISHED_KEY, OnboardingFinishedProvider, useOnboardingFinished } from './finished';

async function migratedDb() {
  const db = await createTestDb();
  await migrate(db);
  return db;
}

/** Renders the provider over `db` with a probe; returns the hook's latest value. */
function renderFinished(db: Db) {
  let latest!: ReturnType<typeof useOnboardingFinished>;
  function Probe() {
    latest = useOnboardingFinished();
    return <Text testID="finished">{`finished:${latest.finished} just:${latest.justFinished}`}</Text>;
  }
  render(
    <DbContext value={db}>
      <OnboardingFinishedProvider>
        <Probe />
      </OnboardingFinishedProvider>
    </DbContext>,
  );
  return { latest: () => latest };
}

const shown = () => screen.getByTestId('finished').props.children as string;

test('nothing saved is not finished', async () => {
  renderFinished(await migratedDb());
  await waitFor(() => expect(shown()).toBe('finished:false just:false'));
});

test('finish() saves it, so the next launch is finished', async () => {
  const db = await migratedDb();
  const first = renderFinished(db);
  await waitFor(() => expect(shown()).toBe('finished:false just:false'));
  await act(async () => {
    await first.latest().finish();
  });
  expect(shown()).toBe('finished:true just:true');
  expect(await getJson(db, FINISHED_KEY)).toBe(true);

  // A second provider over the same database, as on the next launch.
  renderFinished(db);
  await waitFor(() => expect(shown()).toBe('finished:true just:false'));
});

test('an unreadable flag is not finished', async () => {
  const db = await migratedDb();
  const unreadable: Db = { ...db, getFirstAsync: async () => Promise.reject(new Error('disk')) };
  renderFinished(unreadable);
  await waitFor(() => expect(shown()).toBe('finished:false just:false'));
});
