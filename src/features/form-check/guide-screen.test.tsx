import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { failing, foodDb, uncappedText } from '@/features/nutrition/test-utils';
import { DbContext } from '@/lib/db/context';
import { getJson } from '@/lib/db/kv';
import { serialized } from '@/lib/db/serial';

import GuideScreen from './guide-screen';
import { moveById } from './moves/profiles';
import { FormCheckProvider, type SetResult } from './store';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
  Redirect: ({ href }: { href: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return <Text>{`redirect to ${href}`}</Text>;
  },
}));

const params = useLocalSearchParams as jest.Mock;

async function renderGuide(query: Record<string, string>, wrapDb: (db: Awaited<ReturnType<typeof foodDb>>) => Awaited<ReturnType<typeof foodDb>> = (db) => db) {
  params.mockReturnValue(query);
  const db = await foodDb({ answers: { goal: 'Get stronger' } });
  const used = wrapDb(db);
  const wrap = ({ children }: { children: ReactNode }) => (
    <DbContext value={serialized(used)}>
      <FormCheckProvider>{children}</FormCheckProvider>
    </DbContext>
  );
  await render(<GuideScreen />, { wrapper: wrap });
  await screen.findByRole('button', { name: /^Log set/ });
  return db;
}

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

test('camera denied lands on the guide with the banner', async () => {
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await renderGuide({ move: 'bicep-curl', camera: 'off' });
  expect(screen.getByText('Camera is off for muvlet')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Turn it on in Settings' }));
  expect(open).toHaveBeenCalled();
});

test('Android shows the iPhone-for-now note instead of the Settings button', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await renderGuide({ move: 'bicep-curl', camera: 'off' });
  expect(screen.getByText('The camera check is on iPhone for now.')).toBeOnTheScreen();
  expect(screen.queryByText('Camera is off for muvlet')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Turn it on in Settings' })).toBeNull();
});

test('a tracked move with the camera off shows How it goes and its cues', async () => {
  await renderGuide({ move: 'bicep-curl', camera: 'off' });
  const move = moveById('bicep-curl')!;
  expect(screen.getByText('How it goes')).toBeOnTheScreen();
  for (const caption of move.keyCaptions) expect(screen.getByText(caption)).toBeOnTheScreen();
  expect(screen.getByText('Check yourself')).toBeOnTheScreen();
  for (const cue of move.cues.filter((c) => !c.safety)) expect(screen.getByText(cue.text)).toBeOnTheScreen();
  expect(screen.queryByText('Set up')).toBeNull();
  expect(screen.queryByText('Axel · What to feel')).toBeNull();
});

test('a guide move shows why the camera can\'t follow it', async () => {
  await renderGuide({ move: 'triceps-rope-pushdown' });
  const { guide } = moveById('triceps-rope-pushdown')!;
  expect(screen.getByText(guide!.why)).toBeOnTheScreen();
  expect(screen.queryByText('Camera is off for muvlet')).toBeNull();
  expect(screen.getByText('Set up')).toBeOnTheScreen();
  for (const line of [...guide!.setUp, ...guide!.check, guide!.feel]) expect(screen.getByText(line)).toBeOnTheScreen();
  expect(screen.getByText('Axel · What to feel')).toBeOnTheScreen();
  expect(screen.queryByText('How it goes')).toBeNull();
});

test('How to do it opens the sheet', async () => {
  await renderGuide({ move: 'triceps-rope-pushdown' });
  expect(screen.queryByText('Got it')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'How to do it' }));
  expect(await screen.findByText('Got it')).toBeOnTheScreen();
});

test('the logger is labelled with the planned weight, else just reps', async () => {
  await renderGuide({ move: 'triceps-rope-pushdown' });
  expect(screen.getByText('30 lb · reps you did')).toBeOnTheScreen();
});

test('logging a set saves it and moves to the next set', async () => {
  const db = await renderGuide({ move: 'triceps-rope-pushdown' });
  expect(screen.getByText('Set 1 of 3')).toBeOnTheScreen();
  const goal = (moveById('triceps-rope-pushdown')!.goal as { reps: number }).reps;
  await fireEvent.press(screen.getByLabelText('Fewer reps'));
  await fireEvent.press(screen.getByRole('button', { name: 'Log set 1' }));
  expect(await screen.findByText('Set 2 of 3')).toBeOnTheScreen();
  const saved = (await getJson(db, 'formCheck.results')) as SetResult[];
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ move: 'triceps-rope-pushdown', reps: goal - 1, goal: { type: 'reps', reps: goal }, records: [] });
  expect(screen.getByRole('button', { name: 'Log set 2' })).toBeOnTheScreen();
});

test('the logger starts from the goal chosen in setup, and the set keeps it and the side', async () => {
  const db = await renderGuide({ move: 'bicep-curl', camera: 'off', side: 'right', goal: '12' });
  expect(screen.getByText('12')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Log set 1' }));
  expect(await screen.findByText('Set 2 of 3')).toBeOnTheScreen();
  const saved = (await getJson(db, 'formCheck.results')) as SetResult[];
  expect(saved[0]).toMatchObject({ move: 'bicep-curl', side: 'right', reps: 12, goal: { type: 'reps', reps: 12 } });
});

test('a hold starts from its chosen seconds', async () => {
  const db = await renderGuide({ move: 'forearm-plank', camera: 'off', side: 'left', goal: '45' });
  expect(screen.getByText('45')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Log set 1' }));
  await screen.findByText('Set 2 of 3');
  const saved = (await getJson(db, 'formCheck.results')) as SetResult[];
  expect(saved[0]).toMatchObject({ move: 'forearm-plank', holdSeconds: 45, goal: { type: 'hold', seconds: 45 } });
});

test("a goal that isn't a whole number in the move's range falls back to the move's goal", async () => {
  for (const goal of ['1000', 'lots', '10.5']) {
    const db = await renderGuide({ move: 'bicep-curl', camera: 'off', goal });
    expect(screen.getByText('10')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Log set 1' }));
    await screen.findByText('Set 2 of 3');
    const saved = (await getJson(db, 'formCheck.results')) as SetResult[];
    expect(saved[0]).toMatchObject({ reps: 10, goal: { type: 'reps', reps: 10 } });
    expect(saved[0]).not.toHaveProperty('side');
    await screen.unmount();
  }
});

test('after the third set it says All 3 sets logged and Done goes back to the library', async () => {
  await renderGuide({ move: 'triceps-rope-pushdown' });
  for (const n of [1, 2, 3]) {
    await fireEvent.press(screen.getByRole('button', { name: `Log set ${n}` }));
    if (n < 3) await screen.findByText(`Set ${n + 1} of 3`);
  }
  expect(await screen.findByText('All 3 sets logged')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(router.dismissTo).toHaveBeenCalledWith('/form-check');
});

test('a failed log alerts and keeps the set number', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderGuide({ move: 'triceps-rope-pushdown' }, (db) => failing(db, 'writes'));
  await fireEvent.press(screen.getByRole('button', { name: 'Log set 1' }));
  await act(async () => {});
  expect(alert).toHaveBeenCalledWith("Couldn't save that", 'Try logging the set again.');
  expect(screen.getByText('Set 1 of 3')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Log set 1' })).toBeOnTheScreen();
});

test('an unknown move goes back to the library', async () => {
  params.mockReturnValue({ move: 'nope' });
  const db = await foodDb({ answers: { goal: 'Get stronger' } });
  await render(<GuideScreen />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <DbContext value={serialized(db)}>
        <FormCheckProvider>{children}</FormCheckProvider>
      </DbContext>
    ),
  });
  expect(screen.getByText('redirect to /form-check')).toBeOnTheScreen();
});

test('text is capped', async () => {
  await renderGuide({ move: 'triceps-rope-pushdown' });
  // The rep count is a display numeral (uncapped on purpose).
  expect(uncappedText(['12'])).toEqual([]);
});
