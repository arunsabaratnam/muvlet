import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { failing, foodDb, uncappedText } from '@/features/nutrition/test-utils';
import { DbContext } from '@/lib/db/context';
import { getJson, setJson } from '@/lib/db/kv';
import { serialized } from '@/lib/db/serial';
import type { Db } from '@/lib/db/types';

import { moveById } from './moves/profiles';
import type { MoveProfile } from './moves/types';
import type { AudioRoute } from './pose-camera';
import { DEFAULT_SETTINGS, FormCheckProvider, type FormCheckSettings } from './store';
import { VoiceSheet } from './voice-sheet';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const curl = moveById('bicep-curl')!;
const squat = moveById('bodyweight-squat')!;
const plank = moveById('forearm-plank')!;

type Setup = { settings?: Partial<FormCheckSettings>; route?: AudioRoute; db?: (db: Db) => Db };

async function renderSheet(move: MoveProfile = curl, setup: Setup = {}) {
  const db = await foodDb();
  if (setup.settings) await setJson(db, 'formCheck.settings', { ...DEFAULT_SETTINGS, ...setup.settings });
  const used = setup.db ? setup.db(db) : db;
  const onTest = jest.fn();
  const onClose = jest.fn();
  const wrap = ({ children }: { children: ReactNode }) => (
    <DbContext value={serialized(used)}>
      <FormCheckProvider>{children}</FormCheckProvider>
    </DbContext>
  );
  await render(<VoiceSheet visible move={move} route={setup.route ?? 'speaker'} onTest={onTest} onClose={onClose} />, { wrapper: wrap });
  await screen.findByText("Axel's voice and cues");
  return { db, onTest, onClose };
}

const saved = (db: Db) => getJson<FormCheckSettings>(db, 'formCheck.settings');
const toggle = (name: string, value: boolean) => fireEvent(screen.getByRole('switch', { name }), 'valueChange', value);

afterEach(() => jest.restoreAllMocks());

test('shows the voice, the counts and a switch for each cue Axel watches for', async () => {
  await renderSheet();
  expect(screen.getByRole('button', { name: 'Done' })).toBeOnTheScreen();
  expect(screen.getByText('Axel speaks')).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'Out loud' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Headphones' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: 'Off' })).not.toBeChecked();
  expect(screen.getByText('With voice off, cues stay on screen in big type.')).toBeOnTheScreen();
  expect(screen.getByRole('switch', { name: 'Count my reps out loud' }).props.value).toBe(true);
  // A curl has no hold to count down.
  expect(screen.queryByRole('switch', { name: 'Count down the last 3 seconds' })).toBeNull();
  expect(screen.getByText('Cues for bicep curl')).toBeOnTheScreen();
  for (const cue of curl.cues) expect(screen.getByRole('switch', { name: cue.text }).props.value).toBe(true);
  expect(screen.getByText("If one keeps coming up when you're doing it right, turn it off. Safety cues and your limits always stay on.")).toBeOnTheScreen();
  expect(uncappedText()).toEqual([]);
});

test('sheet saves the voice mode and a muted cue', async () => {
  const { db } = await renderSheet();
  await fireEvent.press(screen.getByRole('radio', { name: 'Headphones' }));
  expect(screen.getByRole('radio', { name: 'Headphones' })).toBeChecked();
  await toggle('Keep your torso still', false);
  expect(screen.getByRole('switch', { name: 'Keep your torso still' }).props.value).toBe(false);
  await toggle('Count my reps out loud', false);
  // Each change builds on the one before it, even before that one is stored.
  await waitFor(async () => expect(await saved(db)).toEqual({ ...DEFAULT_SETTINGS, voice: 'headphones', mutedCues: ['torso-swing'], countAloud: false }));
  await toggle('Keep your torso still', true);
  await waitFor(async () => expect((await saved(db))?.mutedCues).toEqual([]));
});

test('safety cues have no switch', async () => {
  await renderSheet(squat);
  expect(screen.getByText('Cues for bodyweight squat')).toBeOnTheScreen();
  expect(screen.getByRole('switch', { name: 'Stand all the way up' })).toBeOnTheScreen();
  expect(screen.queryByRole('switch', { name: 'Push your knees out' })).toBeNull();
  expect(screen.queryByText('Push your knees out')).toBeNull();
});

test('the countdown switch shows for a hold, with no rep count to say', async () => {
  const { db } = await renderSheet(plank);
  expect(screen.getByText('Of a hold')).toBeOnTheScreen();
  expect(screen.queryByRole('switch', { name: 'Count my reps out loud' })).toBeNull();
  await toggle('Count down the last 3 seconds', false);
  await waitFor(async () => expect((await saved(db))?.lastSeconds).toBe(false));
  expect(screen.getByRole('switch', { name: 'Lower your hips to a straight line' })).toBeOnTheScreen();
  expect(screen.queryByRole('switch', { name: 'Lift your hips a little' })).toBeNull();
});

test('a failed settings save reverts the control', async () => {
  jest.spyOn(Alert, 'alert');
  await renderSheet(curl, { db: db => failing(db, 'writes') });
  await fireEvent.press(screen.getByRole('radio', { name: 'Off' }));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Couldn't save that"));
  expect(screen.getByRole('radio', { name: 'Out loud' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Off' })).not.toBeChecked();
  await toggle('Keep your elbow by your side', false);
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledTimes(2));
  expect(screen.getByRole('switch', { name: 'Keep your elbow by your side' }).props.value).toBe(true);
});

test('Test says connect headphones when headphones-only and on the speaker', async () => {
  const { onTest } = await renderSheet(curl, { settings: { voice: 'headphones' } });
  expect(screen.queryByText('Connect headphones to hear Axel.')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Test voice' }));
  expect(screen.getByText('Connect headphones to hear Axel.')).toBeOnTheScreen();
  expect(onTest).not.toHaveBeenCalled();
  expect(uncappedText()).toEqual([]);
  // Out loud plays on the speaker, so the line goes and Test speaks.
  await fireEvent.press(screen.getByRole('radio', { name: 'Out loud' }));
  expect(screen.queryByText('Connect headphones to hear Axel.')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Test voice' }));
  expect(onTest).toHaveBeenCalledTimes(1);
});

test('Test speaks with headphones in, and does nothing with the voice off', async () => {
  const { onTest } = await renderSheet(curl, { settings: { voice: 'headphones' }, route: 'headphones' });
  await fireEvent.press(screen.getByRole('button', { name: 'Test voice' }));
  expect(onTest).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Connect headphones to hear Axel.')).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Off' }));
  expect(screen.getByRole('button', { name: 'Test voice' })).toBeDisabled();
});

test('Done closes', async () => {
  const { onClose } = await renderSheet();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
