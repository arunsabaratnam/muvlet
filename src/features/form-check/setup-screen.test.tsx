import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import 'react-native-gesture-handler/jestSetup';

import { foodDb, uncappedText } from '@/features/nutrition/test-utils';
import { NutritionSettingsProvider } from '@/features/nutrition/settings-store';
import { DbContext } from '@/lib/db/context';
import { setJson } from '@/lib/db/kv';
import { serialized } from '@/lib/db/serial';
import type { Answers } from '@/features/onboarding/answers';

import { FormCheckProvider, type SetResult } from './store';
import SetupScreen from './setup-screen';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
  Redirect: ({ href }: { href: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return <Text>{`redirect to ${href}`}</Text>;
  },
}));

const params = useLocalSearchParams as jest.Mock;

const result = (id: string, move: SetResult['move'], goal: SetResult['goal'], extra: Partial<SetResult>, endedAt: number): SetResult => ({
  id,
  move,
  goal,
  reps: 0,
  records: [],
  endedAt,
  ...extra,
});

async function renderSetup(move: string, { answers, results = [] }: { answers?: Partial<Answers>; results?: SetResult[] } = {}) {
  params.mockReturnValue({ move });
  const db = await foodDb({ answers: { goal: 'Get stronger', ...answers } });
  if (results.length) await setJson(db, 'formCheck.results', results);
  const wrap = ({ children }: { children: ReactNode }) => (
    <DbContext value={serialized(db)}>
      <NutritionSettingsProvider>
        <FormCheckProvider>{children}</FormCheckProvider>
      </NutritionSettingsProvider>
    </DbContext>
  );
  await render(<SetupScreen />, { wrapper: wrap });
  await screen.findByText('Start form check');
}

beforeEach(() => jest.clearAllMocks());

test('shows the caution only when the area is in the person\'s limits', async () => {
  await renderSetup('bicep-curl', { answers: { limits: ['Elbows'] } });
  expect(screen.getByText('Going easy on your elbows')).toBeOnTheScreen();
  expect(screen.getByText('Pick a light weight and stop just short of locking out.')).toBeOnTheScreen();
});

test("a plank's caution doesn't suggest a bent-knee hold the timer won't count", async () => {
  await renderSetup('forearm-plank', { answers: { limits: ['Lower back'] } });
  expect(screen.getByText('Going easy on your lower back')).toBeOnTheScreen();
  expect(screen.getByText('Stop if your lower back aches.')).toBeOnTheScreen();
});

test('no caution when the area is not in the limits', async () => {
  await renderSetup('bicep-curl', { answers: { limits: ['Knees'] } });
  expect(screen.queryByText('Going easy on your elbows')).toBeNull();
});

test('side choice and goal go into the session params', async () => {
  await renderSetup('bicep-curl');
  expect(screen.getByRole('radio', { name: 'Left arm' })).toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: 'Right arm' }));
  await fireEvent.press(screen.getByLabelText('More reps'));
  await fireEvent.press(screen.getByLabelText('More reps'));
  await fireEvent.press(screen.getByLabelText('Fewer reps'));
  await fireEvent.press(screen.getByRole('button', { name: 'Start form check' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/form-check/session/[move]',
    params: { move: 'bicep-curl', side: 'right', goal: '11' },
  });
});

test('a move without a side question sends no side, and the goal stays in range', async () => {
  await renderSetup('bodyweight-squat');
  expect(screen.queryByRole('radio')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Start form check' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/form-check/session/[move]',
    params: { move: 'bodyweight-squat', goal: '12' },
  });
});

test('a hold goal steps in seconds and shows m:ss', async () => {
  await renderSetup('forearm-plank', {
    results: [result('a', 'forearm-plank', { type: 'hold', seconds: 60 }, { holdSeconds: 45 }, 2)],
  });
  expect(screen.getByText('Hold')).toBeOnTheScreen();
  expect(screen.getByText('1:00')).toBeOnTheScreen();
  expect(screen.getByText('Last time: 0:45')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('More time'));
  expect(screen.getByText('1:15')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Start form check' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/form-check/session/[move]',
    params: { move: 'forearm-plank', side: 'left', goal: '75' },
  });
});

test('last time shows the newest result', async () => {
  await renderSetup('bicep-curl', {
    results: [
      result('b', 'bicep-curl', { type: 'reps', reps: 10 }, { reps: 8 }, 5),
      result('a', 'bicep-curl', { type: 'reps', reps: 10 }, { reps: 3 }, 1),
    ],
  });
  expect(screen.getByText('Last time: 8 of 10')).toBeOnTheScreen();
});

test('no result, no last time line', async () => {
  await renderSetup('bicep-curl');
  expect(screen.queryByText(/Last time/)).toBeNull();
});

test('the How to do it pill opens the sheet', async () => {
  await renderSetup('bicep-curl');
  expect(screen.queryByText('Got it')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'How to do it' }));
  expect(await screen.findByText('Got it')).toBeOnTheScreen();
});

test('unknown moves go back to the library', async () => {
  await renderSetup('nope').catch(() => {});
  expect(screen.getByText('redirect to /form-check')).toBeOnTheScreen();
});

test('guide moves redirect to their guide page', async () => {
  await renderSetup('lateral-raise').catch(() => {});
  expect(screen.getByText('redirect to /form-check/guide/lateral-raise')).toBeOnTheScreen();
});

test('text is capped', async () => {
  await renderSetup('bicep-curl', {
    answers: { limits: ['Elbows'] },
    results: [result('a', 'bicep-curl', { type: 'reps', reps: 10 }, { reps: 8 }, 1)],
  });
  // The goal numeral is a display numeral (uncapped on purpose).
  expect(uncappedText(['10'])).toEqual([]);
});
