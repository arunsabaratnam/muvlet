import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { Alert, Dimensions, PixelRatio, StyleSheet } from 'react-native';
import 'react-native-gesture-handler/jestSetup';

import { MAX_TEXT_GROWTH } from '@/constants/theme';
import { failing, uncappedText } from '@/features/nutrition/test-utils';
import { DEFAULT_ANSWERS } from '@/features/onboarding/answers';
import { loadAnswers } from '@/features/onboarding/saved-answers';
import { getJson } from '@/lib/db/kv';

import { appState, audioRoute, fake, play, prepareSessionTests, renderSession, session, setVoiceActive } from './session-test-kit';
import { crowdFrames, curlFrames, hiddenFrames, plankFrames, type TimedFrame } from './synthetic-frames';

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
  useFocusEffect: (callback: () => () => void) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react');
    React.useEffect(() => callback(), [callback]);
  },
  Redirect: () => null,
}));
jest.mock('./pose-camera', () => ({ getPoseCamera: () => null }));

/** Frames standing still until the set is live: a second of checks, the 3 s countdown, and a frame to spare. */
const TO_LIVE = 34;
/** `curls()` stands still this many frames before the first rep, and each rep takes `REP`. */
const LEAD = 37;
const REP = 32;
const curls = (reps: number, opts: Parameters<typeof curlFrames>[1] = {}) => curlFrames(reps, { lead: 4500, ...opts });
const SUMMARY = { pathname: '/form-check/summary/[move]', params: { move: 'bicep-curl' } };
const ELBOW_CUE = 'Keep your elbow by your side';

/** Plays frames one at a time until `done()`; returns how many were played. */
async function playUntil(frames: TimedFrame[], done: () => boolean) {
  for (let i = 0; i < frames.length; i++) {
    await play(1, [frames[i]]);
    if (done()) return i + 1;
  }
  throw new Error('It never happened in these frames');
}

const results = (db: Awaited<ReturnType<typeof renderSession>>) => getJson<{ reps: number; hurt?: string }[]>(db, 'formCheck.results');

/** What Axel has said out loud so far, and a way to let a line finish. */
const speak = jest.mocked(Speech.speak);
const said = () => speak.mock.calls.map(([text]) => text);
const finish = (text: string) => speak.mock.calls.filter(([line]) => line === text).forEach(([, options]) => options?.onDone?.());

type Host = { type: unknown; props: Record<string, number>; children: (Host | string)[] };
/** react-native-svg draws RNSVG* host nodes; collect them by type. */
const all = (node: Host, type: string): Host[] => [
  ...(node.type === type ? [node] : []),
  ...node.children.flatMap(child => (typeof child === 'string' ? [] : all(child, type))),
];

prepareSessionTests();

test('inactive mid-set pauses and Carry on remounts the camera', async () => {
  await renderSession();
  await play(TO_LIVE);
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
  await act(() => appState('inactive'));
  expect(screen.getByText('Pick up where you left off?')).toBeOnTheScreen();
  expect(screen.queryByTestId('pose-camera')).toBeNull();
  await act(() => appState('active'));
  await fireEvent.press(screen.getByRole('button', { name: 'Carry on from 0' }));
  expect(screen.getByTestId('pose-camera')).toBeOnTheScreen();
});

test('an onStatus interruption shows Pick up where you left off', async () => {
  await renderSession();
  await play(LEAD + REP, curls(1));
  expect(screen.getByLabelText('1 of 10 reps')).toBeOnTheScreen();
  await act(() => session.camera?.onStatus({ nativeEvent: { message: 'Camera interrupted.' } }));
  expect(screen.getByText('Pick up where you left off?')).toBeOnTheScreen();
  expect(screen.getByText('The set paused a moment ago.')).toBeOnTheScreen();
  expect(screen.getByText('Bicep curl · left arm')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Carry on from 1' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Keep 1 rep and end the set' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Redo the set' })).toBeOnTheScreen();
  expect(screen.queryByTestId('pose-camera')).toBeNull();
  // The minutes keep up while it stays open.
  await act(() => jest.advanceTimersByTime(60_000));
  expect(screen.getByText('The set paused 1 minute ago.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Redo the set' }));
  expect(screen.getByText('Get in frame')).toBeOnTheScreen();
});

test('background shows Pick up where you left off', async () => {
  await renderSession();
  await play(LEAD + REP, curls(1));
  await act(() => appState('background'));
  expect(screen.getByText('Pick up where you left off?')).toBeOnTheScreen();
  // Back four minutes later.
  jest.setSystemTime(Date.now() + 4 * 60_000);
  await act(() => appState('active'));
  expect(screen.getByText('The set paused 4 minutes ago.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Keep 1 rep and end the set' }));
  expect(screen.getByText('Set done')).toBeOnTheScreen();
  expect(screen.getByText('1 of 10 reps')).toBeOnTheScreen();
});

test('resume Carry on goes back to Get in frame', async () => {
  await renderSession();
  await play(LEAD + REP, curls(1));
  await act(() => appState('background'));
  await act(() => appState('active'));
  await fireEvent.press(screen.getByRole('button', { name: 'Carry on from 1' }));
  // The phone may have moved, so the four checks come first, not the countdown.
  expect(screen.getByText('Get in frame')).toBeOnTheScreen();
  expect(screen.queryByText('Get into position')).toBeNull();
  // No outline from before the interruption; the next frame draws one.
  expect(screen.queryByTestId('frame-outline')).toBeNull();
  const still = curls(0);
  await play(1, still);
  expect(screen.getByTestId('frame-outline')).toBeOnTheScreen();
  await play(TO_LIVE - 1, still.slice(1));
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
  expect(screen.getByLabelText('1 of 10 reps')).toBeOnTheScreen();
});

test('tap pauses and shows the three choices', async () => {
  await renderSession();
  await play(LEAD + 2 * REP, curls(2, { drift: true }));
  expect(screen.getByLabelText('2 of 10 reps')).toBeOnTheScreen();
  // Anywhere on the live screen.
  await fireEvent.press(screen.getByTestId('live-set'));
  expect(screen.getByText('Paused')).toBeOnTheScreen();
  expect(screen.getByText('You came to the phone, so I stopped counting.')).toBeOnTheScreen();
  expect(screen.getByText('Axel · so far')).toBeOnTheScreen();
  expect(screen.getByText('Torso stayed still. Elbow drifted forward on 2 reps.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: "Carry on: I'll count you in" })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'End set and keep 2 reps' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Something hurts' })).toBeOnTheScreen();
  expect(screen.queryByTestId('pose-camera')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: "Carry on: I'll count you in" }));
  expect(screen.getByText('Get into position')).toBeOnTheScreen();
  expect(screen.getByTestId('pose-camera')).toBeOnTheScreen();
});

test('Cancel in the countdown after Carry on goes back to Paused with the reps', async () => {
  const db = await renderSession();
  await play(LEAD + REP, curls(1));
  await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
  await fireEvent.press(screen.getByRole('button', { name: "Carry on: I'll count you in" }));
  expect(screen.getByText('Get into position')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(router.back).not.toHaveBeenCalled();
  expect(screen.getByText('Paused')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'End set and keep 1 rep' })).toBeOnTheScreen();
  expect(screen.queryByTestId('pose-camera')).toBeNull();
  await act(() => jest.advanceTimersByTime(5000));
  expect(await results(db)).toBeNull();
});

test('Cancel in Get in frame after Resume goes back to Paused with the reps', async () => {
  await renderSession();
  await play(LEAD + REP, curls(1));
  await act(() => appState('background'));
  await act(() => appState('active'));
  await fireEvent.press(screen.getByRole('button', { name: 'Carry on from 1' }));
  expect(screen.getByText('Get in frame')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(router.back).not.toHaveBeenCalled();
  expect(screen.getByText('Paused')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'End set and keep 1 rep' })).toBeOnTheScreen();
});

test('Cancel in the countdown of a set not yet started leaves', async () => {
  await renderSession();
  await play(10);
  expect(screen.getByText('Get into position')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Paused')).toBeNull();
});

test('Something hurts saves the area and ends the set', async () => {
  const db = await renderSession();
  await play(LEAD + REP, curls(1));
  await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Something hurts' }));
  expect(screen.getByText('Stop here. What hurts?')).toBeOnTheScreen();
  expect(screen.getByText('This set has ended. Your 1 rep is kept.')).toBeOnTheScreen();
  expect(screen.getByText('When to get help')).toBeOnTheScreen();
  // Nothing picked yet, so there's nothing to go easy on.
  expect(screen.getByRole('button', { name: 'Go easy on it from now on' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('radio', { name: 'Wrists' }));
  expect(screen.getByRole('radio', { name: 'Wrists' })).toBeChecked();
  await fireEvent.press(screen.getByRole('button', { name: 'Go easy on wrists from now on' }));
  // Straight to the summary: no celebration after something hurt.
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(SUMMARY));
  expect(screen.queryByText('Set done')).toBeNull();
  expect((await loadAnswers(db))?.limits).toEqual(['Wrists']);
  await waitFor(async () => expect(await results(db)).toEqual([expect.objectContaining({ reps: 1, hurt: 'Wrists' })]));
});

test('a set ended by Something hurts skips Set done and is kept, even with no reps', async () => {
  const db = await renderSession();
  await play(TO_LIVE);
  await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Something hurts' }));
  // Nothing to keep, so it doesn't say so.
  expect(screen.getByText('This set has ended.')).toBeOnTheScreen();
  expect(screen.queryByText(/kept/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(SUMMARY));
  expect(screen.queryByText('Set done')).toBeNull();
  await waitFor(async () => expect(await results(db)).toEqual([expect.objectContaining({ reps: 0, hurt: 'unspecified' })]));
});

test('Paused with nothing counted leaves without saving', async () => {
  const db = await renderSession();
  await play(TO_LIVE);
  await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
  expect(screen.queryByRole('button', { name: 'End set and keep 0 reps' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Leave without saving' }));
  expect(router.back).toHaveBeenCalledTimes(1);
  await act(() => jest.advanceTimersByTime(5000));
  expect(router.replace).not.toHaveBeenCalled();
  expect(await results(db)).toBeNull();
});

test('Resume with nothing counted leaves without saving', async () => {
  // Interrupted as a plank goes live, before a second was held.
  const db = await renderSession({ move: 'forearm-plank', side: 'left', goal: '30' });
  await play(TO_LIVE, plankFrames(5));
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
  await act(() => appState('background'));
  expect(screen.getByText('Pick up where you left off?')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Carry on from 0:00' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Keep 0:00 and end the set' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Leave without saving' }));
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(await results(db)).toBeNull();
});

test('Something hurts removes the Nothing answer and works with no saved answers', async () => {
  for (const answers of [{ limits: ['Nothing'] }, null]) {
    (router.replace as jest.Mock).mockClear();
    const db = await renderSession({}, fake(), { answers });
    await play(TO_LIVE);
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Something hurts' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Wrists' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Go easy on wrists from now on' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(SUMMARY));
    const saved = await loadAnswers(db);
    if (answers) expect(saved?.limits).toEqual(['Wrists']);
    else expect(saved).toEqual({ ...DEFAULT_ANSWERS, limits: ['Wrists'] });
    await screen.unmount();
  }
});

test("a go-easy area that can't be saved alerts, and the set still ends", async () => {
  jest.spyOn(Alert, 'alert');
  await renderSession({}, fake(), { db: db => failing(db, 'writes') });
  await play(TO_LIVE);
  await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Something hurts' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Knees' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Go easy on knees from now on' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(SUMMARY));
  expect(Alert.alert).toHaveBeenCalledWith("Couldn't save that");
});

test('the count and cue render at font scale 1.4', async () => {
  jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1.4);
  await renderSession();
  await playUntil(curls(2, { drift: true }), () => screen.queryByText(ELBOW_CUE) !== null);
  const count = screen.getByText('0');
  expect(count.props.maxFontSizeMultiplier).toBe(1);
  expect(screen.getByText('/ 10').props.maxFontSizeMultiplier).toBe(1);
  const cue = screen.getByText(ELBOW_CUE);
  expect(cue.props.maxFontSizeMultiplier).toBe(MAX_TEXT_GROWTH);
  // It wraps rather than cutting off.
  expect(cue.props.numberOfLines).toBeUndefined();
  expect(screen.getByText('Adjust')).toBeOnTheScreen();
});

test('a small phone at the largest text size keeps Pause and makes room for the cue', async () => {
  // An iPhone SE (375 × 667) at the largest text size the app allows.
  const window = Dimensions.get('window');
  await act(async () => Dimensions.set({ window: { ...window, width: 375, height: 667, fontScale: 1.4 } }));
  const stageOf = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 343, height } } });
  try {
    await renderSession();
    await playUntil(curls(2, { drift: true }), () => screen.queryByText(ELBOW_CUE) !== null);
    // The count is drawn smaller on a short screen: 104 pt instead of 144.
    expect(StyleSheet.flatten(screen.getByText('0').props.style)).toMatchObject({ fontSize: 98, lineHeight: 104 });
    // Room for the outline, but not the range bar's labels.
    await fireEvent(screen.getByTestId('live-stage'), 'layout', stageOf(120));
    expect(screen.getByLabelText(/^Range of motion/)).toBeOnTheScreen();
    expect(screen.queryByText('Top')).toBeNull();
    // No room: the outline and the bar go; the cue and Pause stay.
    await fireEvent(screen.getByTestId('live-stage'), 'layout', stageOf(60));
    expect(screen.queryByTestId('live-figure')).toBeNull();
    expect(screen.queryByLabelText(/^Range of motion/)).toBeNull();
    expect(screen.getByText(ELBOW_CUE)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeOnTheScreen();
    // Room again brings them back, labels and all.
    await fireEvent(screen.getByTestId('live-stage'), 'layout', stageOf(200));
    expect(screen.getByTestId('live-figure')).toBeOnTheScreen();
    expect(screen.getByText('Top')).toBeOnTheScreen();

    // Lost, with its longer card, does the same.
    await play(8, hiddenFrames(8, { start: 30_000 }));
    expect(screen.getByText("I can't see your left arm")).toBeOnTheScreen();
    await fireEvent(screen.getByTestId('live-stage'), 'layout', stageOf(60));
    expect(screen.queryByTestId('live-figure')).toBeNull();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeOnTheScreen();

    // Everything OK? shrinks its title and leaves Axel out.
    await act(() => jest.advanceTimersByTime(1000));
    expect(StyleSheet.flatten(screen.getByText('Everything OK?').props.style)).toMatchObject({ fontSize: 34 });
  } finally {
    await act(async () => Dimensions.set({ window }));
  }
});

test('the right arm highlights the right elbow', async () => {
  await renderSession({ side: 'right' });
  const frames = curls(1, { side: 'right', drift: true });
  const played = await playUntil(frames, () => screen.queryByText(ELBOW_CUE) !== null);
  const figure = screen.getByTestId('live-figure');
  await fireEvent(figure, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 280 } } });
  // The head, and the ring on the elbow: right-side frames have no left elbow to ring.
  const circles = all(figure as unknown as Host, 'RNSVGCircle');
  expect(circles).toHaveLength(2);
  const { joints, aspectRatio } = frames[played - 1].frame;
  const elbow = joints.rightElbow!;
  // The outline is mirrored, 280 square, and x keeps the frame's aspect ratio about the middle.
  expect(circles[1].props.cx / 280).toBeCloseTo(0.5 + (0.5 - elbow.x) * aspectRatio, 3);
  expect(circles[1].props.cy / 280).toBeCloseTo(elbow.y, 3);
});

test('lost by a second person says Only you in frame', async () => {
  await renderSession();
  await play(LEAD + REP, curls(1));
  await play(8, crowdFrames(8, { start: 20_000 }));
  expect(screen.getByText('Counting paused')).toBeOnTheScreen();
  expect(screen.getByLabelText('1 of 10 reps, counting paused')).toBeOnTheScreen();
  expect(screen.getByText('Only you in frame, please')).toBeOnTheScreen();
  expect(screen.getByText("Counting starts again once it's just you. Your 1 rep is safe.")).toBeOnTheScreen();
  // A hidden wrist says which arm.
  await play(4, hiddenFrames(4, { start: 30_000 }));
  expect(screen.getByText("I can't see your left arm")).toBeOnTheScreen();
  expect(screen.getByText("Step back a little. Your 1 rep is safe, and counting starts again once you're back.")).toBeOnTheScreen();
  // Back in view, counting carries on.
  await play(4, curlFrames(0, { start: 40_000, lead: 375 }));
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
});

test('reaching the goal shows Set done, saves and opens the summary', async () => {
  const db = await renderSession({ goal: '5' });
  const frames = curls(5);
  await play(LEAD + 3 * REP, frames);
  // Three clean reps in a row.
  expect(screen.getByText('Good')).toBeOnTheScreen();
  expect(screen.getByText('Your elbow stayed put')).toBeOnTheScreen();
  await play(2 * REP, frames.slice(LEAD + 3 * REP));
  expect(screen.getByText('Set done')).toBeOnTheScreen();
  expect(screen.getByLabelText('Set done, 5 of 5 reps')).toBeOnTheScreen();
  expect(screen.getByText('5 of 5 reps')).toBeOnTheScreen();
  // The last five were clean.
  expect(screen.getByText('Your elbow stayed put')).toBeOnTheScreen();
  expect(screen.getByText('Your summary opens in a moment')).toBeOnTheScreen();
  expect(screen.queryByTestId('pose-camera')).toBeNull();
  expect(router.replace).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(2500));
  expect(router.replace).toHaveBeenCalledWith(SUMMARY);
  await waitFor(async () => expect(await results(db)).toEqual([
    expect.objectContaining({ id: expect.stringMatching(/^bicep-curl-\d+$/), move: 'bicep-curl', reps: 5, records: expect.any(Array) }),
  ]));
  await act(() => jest.advanceTimersByTime(10_000));
  expect(router.replace).toHaveBeenCalledTimes(1);
});

test('leaving during Set done still saves the set', async () => {
  const db = await renderSession({ goal: '1' });
  await play(LEAD + REP, curls(1));
  expect(screen.getByText('Set done')).toBeOnTheScreen();
  // Gone before the summary opens.
  await screen.unmount();
  await act(() => jest.advanceTimersByTime(5000));
  await waitFor(async () => expect(await results(db)).toEqual([expect.objectContaining({ reps: 1 })]));
  expect(router.replace).not.toHaveBeenCalled();
});

test('a failed save still opens the summary and alerts', async () => {
  jest.spyOn(Alert, 'alert');
  await renderSession({ goal: '1' }, fake(), { db: db => failing(db, 'writes') });
  await play(LEAD + REP, curls(1));
  expect(screen.getByText('Set done')).toBeOnTheScreen();
  await act(() => jest.advanceTimersByTime(2500));
  expect(router.replace).toHaveBeenCalledWith(SUMMARY);
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Couldn't save that", 'Your set is still shown.'));
});

test('text is capped', async () => {
  // Display numerals don't grow: the count, the goal beside it, the hold timer, Set done's count.
  const numerals = (text: string) => /^(\/ )?\d+(:\d\d)?$/.test(text);
  const capped = () => uncappedText().filter(text => !numerals(text));

  await renderSession({ goal: '2' });
  await playUntil(curls(2, { drift: true }), () => screen.queryByText(ELBOW_CUE) !== null);
  expect(capped()).toEqual([]);
  // Out of frame: Everything OK?
  await act(() => jest.advanceTimersByTime(1000));
  expect(screen.getByText('Everything OK?')).toBeOnTheScreen();
  expect(capped()).toEqual([]);
  // A hidden wrist: lost.
  await play(8, hiddenFrames(8, { start: 30_000 }));
  expect(screen.getByText("I can't see your left arm")).toBeOnTheScreen();
  expect(capped()).toEqual([]);
  // Paused, and Something hurts.
  await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
  expect(capped()).toEqual([]);
  await fireEvent.press(screen.getByRole('button', { name: 'Something hurts' }));
  expect(capped()).toEqual([]);
  // Done ends the set with no area, straight to the summary.
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(SUMMARY));
  await screen.unmount();

  // Set done, after a set that reached its goal.
  await renderSession({ goal: '1' });
  await play(LEAD + REP, curls(1));
  expect(screen.getByText('Set done')).toBeOnTheScreen();
  expect(capped()).toEqual([]);
  await screen.unmount();

  // Interrupted, then a plank hold with its Good card.
  await renderSession({ move: 'forearm-plank', side: 'left', goal: '30' });
  await play(TO_LIVE, plankFrames(12));
  await act(() => appState('background'));
  expect(screen.getByText('Pick up where you left off?')).toBeOnTheScreen();
  expect(capped()).toEqual([]);
  await screen.unmount();
  await renderSession({ move: 'forearm-plank', side: 'left', goal: '30' });
  // Live at about 4 s, then 5 s of holding.
  await play(80, plankFrames(11));
  expect(screen.getByText('Hips level. Hold it there')).toBeOnTheScreen();
  expect(capped()).toEqual([]);
});

test('voice never speaks outside the live set', async () => {
  await renderSession();
  const frames = curls(2);
  // Get in frame and the countdown say nothing.
  await play(TO_LIVE - 4, frames);
  expect(screen.getByText('Get into position')).toBeOnTheScreen();
  expect(said()).toEqual([]);
  // Live: each rep's number as it's counted.
  await play(LEAD + 2 * REP - (TO_LIVE - 4), frames.slice(TO_LIVE - 4));
  expect(screen.getByLabelText('2 of 10 reps')).toBeOnTheScreen();
  expect(said()).toEqual(['1', '2']);
  // Out of view quiets him at once, and the frames while lost say nothing.
  jest.mocked(Speech.stop).mockClear();
  await play(8, hiddenFrames(8, { start: 30_000 }));
  expect(screen.getByText("I can't see your left arm")).toBeOnTheScreen();
  expect(Speech.stop).toHaveBeenCalled();
  // Paused, then the app in the background: still nothing.
  await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
  await act(() => appState('background'));
  await act(() => jest.advanceTimersByTime(10_000));
  expect(said()).toEqual(['1', '2']);
  // Leaving the screen quiets him too.
  jest.mocked(Speech.stop).mockClear();
  await screen.unmount();
  expect(Speech.stop).toHaveBeenCalled();
});

test('a cue is said as it comes up, the count gives way to it, and Pause stops it', async () => {
  await renderSession();
  const frames = curls(2, { drift: true });
  let played = await playUntil(frames, () => screen.queryByText(ELBOW_CUE) !== null);
  expect(said()).toEqual([ELBOW_CUE]);
  expect(speak.mock.calls[0][1]).toMatchObject({ language: 'en' });
  // The first rep lands while the cue is still being said, so its number is dropped.
  played += await playUntil(frames.slice(played), () => screen.queryByLabelText('1 of 10 reps') !== null);
  expect(said()).toEqual([ELBOW_CUE]);
  finish(ELBOW_CUE);
  // Once the cue has been said, the next number is.
  await playUntil(frames.slice(played), () => screen.queryByLabelText('2 of 10 reps') !== null);
  expect(said()).toEqual([ELBOW_CUE, '2']);
  jest.mocked(Speech.stop).mockClear();
  await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
  expect(Speech.stop).toHaveBeenCalled();
});

test('secondsLeft fires at 3, 2, 1 for a hold', async () => {
  await renderSession({ move: 'forearm-plank', side: 'left', goal: '15' });
  await playUntil(plankFrames(25), () => screen.queryByText('Set done') !== null);
  expect(said()).toEqual(['3', '2', '1', 'Time. Set done.']);
  // The last line never reports back: the audio session is let go 4 s on regardless.
  setVoiceActive.mockClear();
  await act(() => jest.advanceTimersByTime(3900));
  expect(setVoiceActive).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(100));
  expect(setVoiceActive.mock.calls).toEqual([[false]]);
});

test('the last seconds stay quiet with their switch off, and so does everything with the voice off', async () => {
  await renderSession({ move: 'forearm-plank', side: 'left', goal: '15' }, fake(), { settings: { lastSeconds: false } });
  await playUntil(plankFrames(25), () => screen.queryByText('Set done') !== null);
  expect(said()).toEqual(['Time. Set done.']);
  await screen.unmount();
  speak.mockClear();
  setVoiceActive.mockClear();
  await renderSession({ goal: '2' }, fake(), { settings: { voice: 'off' } });
  await playUntil(curls(2, { drift: true }), () => screen.queryByText('Set done') !== null);
  expect(said()).toEqual([]);
  // Nothing to say, so the audio session is never taken.
  expect(setVoiceActive).not.toHaveBeenCalledWith(true);
});

test("muted cues don't block the Good card", async () => {
  await renderSession({ goal: '5' }, fake(), { settings: { mutedCues: ['elbow-drift'] } });
  const frames = curls(5, { drift: true });
  await play(LEAD + 3 * REP, frames);
  // Never shown or said, and three reps that only drifted count as clean.
  expect(screen.queryByText(ELBOW_CUE)).toBeNull();
  expect(screen.getByText('Good')).toBeOnTheScreen();
  expect(screen.getByText('Your elbow stayed put')).toBeOnTheScreen();
  expect(said()).not.toContain(ELBOW_CUE);
  await play(2 * REP, frames.slice(LEAD + 3 * REP));
  expect(screen.getByText('Set done')).toBeOnTheScreen();
  expect(screen.getByText('Your elbow stayed put')).toBeOnTheScreen();
});

test('a muted cue leaves the so far line on Paused', async () => {
  await renderSession({}, fake(), { settings: { mutedCues: ['elbow-drift'] } });
  await play(LEAD + 2 * REP, curls(2, { drift: true }));
  await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
  expect(screen.getByText('Clean so far.')).toBeOnTheScreen();
});

test('reaching the goal says the last rep and Set done, in full', async () => {
  await renderSession({ goal: '2' });
  await play(LEAD + 2 * REP, curls(2));
  expect(screen.getByText('Set done')).toBeOnTheScreen();
  expect(said()).toEqual(['1', '2. Set done.']);
  // Set done doesn't cut it off; the audio session is let go once it has been said.
  const spoken = speak.mock.invocationCallOrder.at(-1)!;
  await act(() => jest.advanceTimersByTime(2000));
  expect(jest.mocked(Speech.stop).mock.invocationCallOrder.filter(order => order > spoken)).toEqual([]);
  expect(setVoiceActive).not.toHaveBeenCalledWith(false);
  finish('2. Set done.');
  expect(setVoiceActive.mock.calls).toEqual([[true], [false]]);
  await act(() => jest.advanceTimersByTime(5000));
  expect(setVoiceActive.mock.calls).toEqual([[true], [false]]);
});

test('the audio session is taken for the live set and let go on leaving it', async () => {
  await renderSession();
  const frames = curls(2);
  await play(TO_LIVE - 4, frames);
  expect(setVoiceActive).not.toHaveBeenCalled();
  await play(8, frames.slice(TO_LIVE - 4));
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
  expect(setVoiceActive.mock.calls).toEqual([[true]]);
  // Pausing lets it go at once.
  await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
  expect(setVoiceActive.mock.calls).toEqual([[true], [false]]);
  // Back in the set it's taken again; the background and leaving the screen let it go.
  await fireEvent.press(screen.getByRole('button', { name: "Carry on: I'll count you in" }));
  await play(TO_LIVE, curls(0, { start: 20_000 }));
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
  expect(setVoiceActive.mock.calls).toEqual([[true], [false], [true]]);
  await act(() => appState('background'));
  expect(setVoiceActive.mock.calls).toEqual([[true], [false], [true], [false]]);
  await screen.unmount();
  expect(setVoiceActive).toHaveBeenLastCalledWith(false);
});

test('headphones put in before the set starts are heard', async () => {
  // Headphones-only, and none in on Get in frame.
  await renderSession({}, fake(), { settings: { voice: 'headphones' } });
  expect(audioRoute).toHaveBeenCalledTimes(1);
  session.route = 'headphones';
  const frames = curls(1);
  await play(TO_LIVE, frames);
  expect(screen.getByText('Tracking you')).toBeOnTheScreen();
  // Read again on going live.
  expect(audioRoute).toHaveBeenCalledTimes(2);
  expect(setVoiceActive).toHaveBeenLastCalledWith(true);
  await play(LEAD + REP - TO_LIVE, frames.slice(TO_LIVE));
  expect(said()).toEqual(['1']);
});

test('headphones-only on the speaker never takes the audio session', async () => {
  await renderSession({}, fake(), { settings: { voice: 'headphones' } });
  await play(LEAD + REP, curls(1));
  expect(screen.getByLabelText('1 of 10 reps')).toBeOnTheScreen();
  expect(said()).toEqual([]);
  expect(setVoiceActive).not.toHaveBeenCalledWith(true);
});
