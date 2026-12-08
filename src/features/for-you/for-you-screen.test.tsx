import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import ForYouScreen from './for-you-screen';
import { coachHref, readHref, savedHref } from './links';
import { READ_IDS, type ReadId } from './reads';
import { ForYouProvider, type Day } from './store';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

afterEach(() => {
  jest.clearAllMocks();
});

const monday: Day = { date: '2026-12-07', state: 'to-come', first: false };
type Initial = Parameters<typeof ForYouProvider>[0]['initial'];

async function renderPage(initial: Initial = {}) {
  await render(
    <ForYouProvider initial={{ day: monday, ...initial }}>
      <ForYouScreen />
    </ForYouProvider>,
  );
}

const readEach = (ids: readonly ReadId[], on = '2026-12-01') =>
  Object.fromEntries(ids.map((id) => [id, on])) as Partial<Record<ReadId, string>>;

test("today's read on top, then each coach's progress", async () => {
  await renderPage();

  expect(screen.getByText('For you')).toBeOnTheScreen();
  expect(screen.getByText('Your first session, step by step')).toBeOnTheScreen();
  expect(screen.getByText('Your coaches')).toBeOnTheScreen();
  expect(screen.getByLabelText('Rex, Workouts, 0 of 4 read')).toBeOnTheScreen();
  expect(screen.getByLabelText('Axel, Form and setup, 0 of 3 read')).toBeOnTheScreen();
  expect(screen.getByLabelText('Luna, Rest and sleep, 0 of 4 read')).toBeOnTheScreen();
  expect(screen.getByLabelText('Sage, Food, 0 of 3 read')).toBeOnTheScreen();
  // The card above already names it, so the row just says so.
  expect(screen.getByText("Today's read")).toBeOnTheScreen();
  // No bar until there's progress.
  expect(screen.queryAllByTestId('progress-bar')).toHaveLength(0);
  expect(screen.getByText('Next: How heavy should I start?')).toBeOnTheScreen();
  // Nothing else competes with today's read.
  expect(screen.queryByText('Up next')).not.toBeOnTheScreen();
  expect(screen.queryByText('All reads')).not.toBeOnTheScreen();
  expect(screen.queryByText('Saved')).not.toBeOnTheScreen();
});

test('opens today\'s read, a coach, and Saved', async () => {
  await renderPage({ saved: ['protein'] });

  await fireEvent.press(screen.getByLabelText(/^Your first session, step by step/));
  expect(router.push).toHaveBeenCalledWith(readHref('first-session', 'for-you'));

  await fireEvent.press(screen.getByLabelText('Axel, Form and setup, 0 of 3 read'));
  expect(router.push).toHaveBeenCalledWith(coachHref('axel'));

  await fireEvent.press(screen.getByLabelText('Saved, 1'));
  expect(router.push).toHaveBeenCalledWith(savedHref);
});

test('caught up: a calm card, and a tick on every coach', async () => {
  await renderPage({ day: { ...monday, date: '2026-12-08' }, read: readEach(READ_IDS) });

  expect(screen.getByText("You're all caught up")).toBeOnTheScreen();
  expect(screen.getByText('New reads Monday')).toBeOnTheScreen();
  expect(screen.getByLabelText('Rex, Workouts, all 4 read')).toBeOnTheScreen();
  expect(screen.getAllByText(/^All \d read$/)).toHaveLength(4);
});

test("a new read shows on its coach's row", async () => {
  const sageRead = readEach(['protein', 'around-training', 'breakfasts']);
  await renderPage({ day: { ...monday, date: '2026-12-14', state: 'rest' }, read: sageRead });

  expect(screen.getByLabelText('Sage, Food, 3 of 4 read, new read')).toBeOnTheScreen();
  expect(screen.getByText('New')).toBeOnTheScreen();
  expect(screen.getByText("Today's read")).toBeOnTheScreen();
  expect(screen.getAllByTestId('progress-bar')).toHaveLength(1);
});

test("the first Monday drop shows even before a coach's earlier reads", async () => {
  await renderPage({ day: { ...monday, date: '2026-12-14' } });

  expect(screen.getByLabelText('Sage, Food, 0 of 4 read, new read')).toBeOnTheScreen();
  expect(screen.getByText('New: Drinking enough water')).toBeOnTheScreen();
});

test("a coach's row says when today's read is theirs, even one Ask picked", async () => {
  await renderPage({ queued: { date: '2026-12-06', id: 'sleep' } });

  expect(screen.getByText('Sleep and your training')).toBeOnTheScreen();
  expect(screen.getByText("Today's read")).toBeOnTheScreen();
  expect(screen.queryByText('Next: Sore or hurt? How to tell')).not.toBeOnTheScreen();
});

test('the back link goes to Today', async () => {
  await renderPage();
  await fireEvent.press(screen.getByText('Today'));
  expect(router.back).toHaveBeenCalledTimes(1);
});
