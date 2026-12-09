import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { Alert, StyleSheet } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { failing, foodDb, uncappedText } from '@/features/nutrition/test-utils';
import { DbContext } from '@/lib/db/context';
import { getJson, setJson } from '@/lib/db/kv';
import { serialized } from '@/lib/db/serial';

import { moveById } from './moves/profiles';
import { reduce, resultOf, startSession } from './session';
import { DEFAULT_SETTINGS, FormCheckProvider, useFormCheck, type SetResult } from './store';
import SummaryScreen from './summary-screen';
import { plankFrames } from './synthetic-frames';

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
const AMBER = '#F2BF3A';
const BLUE = '#3F6DF3';

const rep = (cues: string[] = [], range = 0.9) => ({ range, cues });
const curl = (extra: Partial<SetResult> = {}): SetResult => ({
  id: 'a',
  move: 'bicep-curl',
  side: 'left',
  goal: { type: 'reps', reps: 10 },
  reps: 8,
  records: [rep(), rep(), rep(), rep(['elbow-drift']), rep(), rep(['elbow-drift', 'too-fast']), rep(['elbow-drift']), rep(['too-fast'])],
  endedAt: 1,
  ...extra,
});

const bg = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor;

/** Puts the result in memory as the set just finished, the way the session does, then shows the summary. */
function Pend({ result, children }: { result: SetResult; children: ReactNode }) {
  const { pending, setPending } = useFormCheck();
  useEffect(() => setPending(result), [result, setPending]);
  return pending ? children : null;
}

async function renderSummary(
  move: string,
  { results = [], pending, muted = [], writesFail }: { results?: SetResult[]; pending?: SetResult; muted?: string[]; writesFail?: boolean } = {},
) {
  params.mockReturnValue({ move });
  const db = await foodDb();
  if (results.length) await setJson(db, 'formCheck.results', results);
  if (muted.length) await setJson(db, 'formCheck.settings', { ...DEFAULT_SETTINGS, mutedCues: muted });
  const used = writesFail ? failing(db, 'writes') : db;
  const wrap = ({ children }: { children: ReactNode }) => (
    <DbContext value={serialized(used)}>
      <FormCheckProvider>{pending ? <Pend result={pending}>{children}</Pend> : children}</FormCheckProvider>
    </DbContext>
  );
  await render(<SummaryScreen />, { wrapper: wrap });
  return db;
}

beforeEach(() => jest.clearAllMocks());

test('shows the count, the move and the side', async () => {
  await renderSummary('bicep-curl', { results: [curl()] });
  expect(await screen.findByText('Set summary')).toBeOnTheScreen();
  expect(screen.getByText('Bicep curl · left arm')).toBeOnTheScreen();
  expect(screen.getByTestId('result-count')).toHaveTextContent('8');
  expect(screen.getByText('of 10 reps · nice effort')).toBeOnTheScreen();
});

test('says well done at the goal', async () => {
  await renderSummary('bicep-curl', { results: [curl({ reps: 10, records: Array.from({ length: 10 }, () => rep()) })] });
  expect(await screen.findByText('of 10 reps · well done')).toBeOnTheScreen();
});

test('chart marks reps with cues amber and missing reps dashed', async () => {
  await renderSummary('bicep-curl', { results: [curl()] });
  await screen.findByText('Set summary');
  expect(bg('rep-1')).toBe(BLUE);
  expect(bg('rep-4')).toBe(AMBER);
  expect(bg('rep-6')).toBe(AMBER);
  expect(bg('rep-8')).toBe(AMBER);
  expect(screen.queryByTestId('rep-short-4')).toBeNull();
  expect(screen.getByTestId('rep-short-9')).toBeOnTheScreen();
  expect(screen.getByTestId('rep-short-10')).toBeOnTheScreen();
  expect(screen.queryByTestId('rep-11')).toBeNull();
  expect(screen.getByText('Good rep')).toBeOnTheScreen();
  expect(screen.getByText('Had a cue')).toBeOnTheScreen();
  expect(screen.getByText('Top')).toBeOnTheScreen();
});

test('What I saw lists each cue with its reps and one green row for a cue never seen', async () => {
  await renderSummary('bicep-curl', { results: [curl()] });
  await screen.findByText('Set summary');
  expect(screen.getByText('Elbow drifted forward')).toBeOnTheScreen();
  expect(screen.getByText('3 reps')).toBeOnTheScreen();
  expect(screen.getByText('Lowered too fast')).toBeOnTheScreen();
  expect(screen.getByText('2 reps')).toBeOnTheScreen();
  expect(screen.getByText('Torso stayed still')).toBeOnTheScreen();
  expect(screen.getByText('All 8 reps')).toBeOnTheScreen();
  expect(screen.queryByText('Torso swung')).toBeNull();
});

test('focus picks the most frequent cue and offers the demo from 2 reps', async () => {
  await renderSummary('bicep-curl', { results: [curl()] });
  expect(await screen.findByText('Your focus next set')).toBeOnTheScreen();
  expect(screen.getByText('Keep your elbow by your side')).toBeOnTheScreen();
  expect(screen.getByText('It came up on 3 of your 8 reps.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText("See how it's done"));
  expect(await screen.findByText('Axel · How to do it')).toBeOnTheScreen();
});

test('a cue that came up once is the focus without a demo button', async () => {
  const once = curl({ reps: 3, records: [rep(), rep(['torso-swing']), rep()] });
  await renderSummary('bicep-curl', { results: [once] });
  expect(await screen.findByText('Keep your torso still')).toBeOnTheScreen();
  expect(screen.getByText('It came up on 1 of your 3 reps.')).toBeOnTheScreen();
  expect(screen.getByText('1 rep')).toBeOnTheScreen();
  expect(screen.queryByText("See how it's done")).toBeNull();
});

test('a clean set shows the good line as Keep it up', async () => {
  await renderSummary('bicep-curl', { results: [curl({ records: Array.from({ length: 8 }, () => rep()) })] });
  expect(await screen.findByText('Keep it up')).toBeOnTheScreen();
  expect(screen.getByText('Your elbow stayed put')).toBeOnTheScreen();
  expect(screen.queryByText('Your focus next set')).toBeNull();
});

test('muted cues are left out of the summary', async () => {
  await renderSummary('bicep-curl', { results: [curl()], muted: ['elbow-drift', 'torso-swing'] });
  await screen.findByText('Set summary');
  expect(screen.queryByText('Elbow drifted forward')).toBeNull();
  expect(screen.queryByText('Torso stayed still')).toBeNull();
  expect(screen.getByText('Lowered too fast')).toBeOnTheScreen();
  expect(screen.getByText('Slow on the way down')).toBeOnTheScreen();
  expect(screen.getByText('It came up on 2 of your 8 reps.')).toBeOnTheScreen();
  // Rep 4 only had a muted cue, so it isn't amber.
  expect(bg('rep-4')).toBe(BLUE);
  expect(bg('rep-8')).toBe(AMBER);
});

test('a hold shows the time and no chart', async () => {
  const hold: SetResult = {
    id: 'h',
    move: 'forearm-plank',
    goal: { type: 'hold', seconds: 45 },
    reps: 0,
    holdSeconds: 42,
    records: [rep(['hips-sag'])],
    endedAt: 1,
  };
  await renderSummary('forearm-plank', { results: [hold] });
  await screen.findByText('Set summary');
  expect(screen.getByTestId('result-count')).toHaveTextContent('0:42');
  expect(screen.getByText('of 0:45 · nice effort')).toBeOnTheScreen();
  expect(screen.getByText('Hips never piked up')).toBeOnTheScreen();
  expect(screen.getByText('Lift your hips a little')).toBeOnTheScreen();
  expect(screen.queryByText('Good rep')).toBeNull();
  expect(screen.queryByTestId('rep-1')).toBeNull();
  expect(screen.queryByText('Fix')).toBeNull();
  expect(screen.queryByText(/reps\b/)).toBeNull();
});

test('a plank whose hips sagged says so, not that they stayed level', async () => {
  let state = startSession(moveById('forearm-plank')!, 'left', { type: 'hold', seconds: 60 }, true);
  // Level through Get in frame and the countdown, then 3 s held, then the hips sag.
  const frames = [...plankFrames(7), ...plankFrames(2, { start: 7125, hips: 'sag' })];
  for (const { frame, at } of frames) state = reduce(state, { type: 'frame', frame, now: at }, []);
  state = reduce(state, { type: 'end', now: 9500 }, []);
  await renderSummary('forearm-plank', { pending: { ...resultOf(state), id: 'sagged' } });
  expect(await screen.findByText('Hips sagged')).toBeOnTheScreen();
  expect(screen.getByTestId('result-count')).toHaveTextContent('0:03');
  expect(screen.queryByText('Hips stayed level')).toBeNull();
  expect(screen.getByText('Hips never piked up')).toBeOnTheScreen();
  expect(screen.getByText('Your focus next set')).toBeOnTheScreen();
  expect(screen.getByText('Lift your hips a little')).toBeOnTheScreen();
  expect(screen.queryByText('Keep it up')).toBeNull();
});

test('a hurt set says to rest', async () => {
  await renderSummary('bicep-curl', { results: [curl({ hurt: 'elbow' })] });
  expect(await screen.findByText('You stopped because something hurt. Rest today.')).toBeOnTheScreen();
  expect(screen.queryByText('Your focus next set')).toBeNull();
  expect(screen.queryByText('Try another set')).toBeNull();
  await fireEvent.press(screen.getByText('Done'));
  expect(router.dismissTo).toHaveBeenCalledWith('/form-check');
});

test('Try another set reuses side and goal', async () => {
  await renderSummary('bicep-curl', { results: [curl({ side: 'right', goal: { type: 'reps', reps: 12 } })] });
  await fireEvent.press(await screen.findByText('Try another set'));
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/form-check/session/[move]',
    params: { move: 'bicep-curl', side: 'right', goal: '12' },
  });
});

test('Change exercise goes back to the library', async () => {
  await renderSummary('bicep-curl', { results: [curl()] });
  await fireEvent.press(await screen.findByText('Change exercise'));
  expect(router.dismissTo).toHaveBeenCalledWith('/form-check');
});

test('fix saves the new number and keeps fixedFrom', async () => {
  const db = await renderSummary('bicep-curl', { results: [curl()] });
  await fireEvent.press(await screen.findByText('Fix'));
  expect(await screen.findByText('How many did you do?')).toBeOnTheScreen();
  expect(screen.getByText("I counted 8. Your number is the one that's logged.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('One more'));
  await fireEvent.press(screen.getByText('Save 9 reps'));
  await act(async () => {});
  expect(screen.getByTestId('result-count')).toHaveTextContent('9');
  const saved = await getJson<SetResult[]>(db, 'formCheck.results');
  expect(saved?.[0]).toMatchObject({ reps: 9, fixedFrom: 8 });
  // The extra rep is a plain full bar with no cue.
  expect(bg('rep-9')).toBe(BLUE);
  expect(screen.queryByTestId('rep-short-9')).toBeNull();
});

test('lowering the count drops the cues from the reps taken away', async () => {
  await renderSummary('bicep-curl', { results: [curl()] });
  await fireEvent.press(await screen.findByText('Fix'));
  for (let i = 0; i < 4; i++) await fireEvent.press(await screen.findByLabelText('One fewer'));
  await fireEvent.press(screen.getByText('Save 4 reps'));
  await act(async () => {});
  // Only rep 4 is left with a cue (elbow drift).
  expect(bg('rep-4')).toBe(AMBER);
  expect(screen.getByText('1 rep')).toBeOnTheScreen();
  expect(screen.queryByText('Lowered too fast')).toBeNull();
  expect(screen.getByText('Torso stayed still')).toBeOnTheScreen();
  expect(screen.getByText('All 4 reps')).toBeOnTheScreen();
  expect(screen.getByText('It came up on 1 of your 4 reps.')).toBeOnTheScreen();
});

test('Keep closes the fix sheet without changing the count', async () => {
  const db = await renderSummary('bicep-curl', { results: [curl()] });
  await fireEvent.press(await screen.findByText('Fix'));
  await fireEvent.press(await screen.findByText('Keep 8'));
  expect(screen.getByTestId('result-count')).toHaveTextContent('8');
  expect((await getJson<SetResult[]>(db, 'formCheck.results'))?.[0].fixedFrom).toBeUndefined();
});

test('a failed fix save alerts and keeps the old number', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderSummary('bicep-curl', { results: [curl()], writesFail: true });
  await fireEvent.press(await screen.findByText('Fix'));
  await fireEvent.press(await screen.findByLabelText('One fewer'));
  await fireEvent.press(screen.getByText('Save 7 reps'));
  await act(async () => {});
  expect(alert).toHaveBeenCalledWith("Couldn't save that", 'Your number stays as it was.');
  expect(screen.getByTestId('result-count')).toHaveTextContent('8');
});

test('Saved on this phone once it is saved, Not saved yet when it is not', async () => {
  await renderSummary('bicep-curl', { results: [curl()] });
  expect(await screen.findByText('Saved on this phone')).toBeOnTheScreen();
  screen.unmount();
  await renderSummary('bicep-curl', { pending: curl({ id: 'unsaved' }) });
  expect(await screen.findByText('Not saved yet')).toBeOnTheScreen();
  expect(screen.queryByText('Saved on this phone')).toBeNull();
});

test('shows the set just finished over an older one', async () => {
  await renderSummary('bicep-curl', { results: [curl()], pending: curl({ id: 'new', reps: 5, records: [rep(), rep(), rep(), rep(), rep()] }) });
  await screen.findByText('Set summary');
  expect(screen.getByTestId('result-count')).toHaveTextContent('5');
});

test('no result redirects to setup', async () => {
  await renderSummary('bicep-curl');
  expect(await screen.findByText('redirect to /form-check/bicep-curl')).toBeOnTheScreen();
});

test('an unknown move redirects to the library', async () => {
  await renderSummary('nope');
  expect(await screen.findByText('redirect to /form-check')).toBeOnTheScreen();
});

test('text is capped', async () => {
  await renderSummary('bicep-curl', { results: [curl()] });
  await screen.findByText('Set summary');
  expect(uncappedText(['8'])).toEqual([]);
  await fireEvent.press(screen.getByText('Fix'));
  await screen.findByText('How many did you do?');
  expect(uncappedText(['8', '9'])).toEqual([]);
});
