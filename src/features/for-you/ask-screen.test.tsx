import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

import AskScreen from './ask-screen';
import { READS } from './reads';

let mockReduceMotion = true;

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({ id: 'bench-setup' })),
}));
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => mockReduceMotion,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

afterEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  mockReduceMotion = true;
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'bench-setup' });
});

const [first, second, third] = READS['bench-setup'].questions;

async function ask(question: string) {
  await fireEvent.press(screen.getByText(question));
}

test('opens with the coach and three questions, and no typing box', async () => {
  await render(<AskScreen />);

  expect(screen.getByText('Axel')).toBeOnTheScreen();
  expect(screen.getByText('Ask me about this read')).toBeOnTheScreen();
  // The heading and the three questions say it; no extra line.
  expect(screen.queryByText('Pick a question to start.')).not.toBeOnTheScreen();
  for (const { question } of [first, second, third]) {
    expect(screen.getByText(question)).toBeOnTheScreen();
  }
  expect(screen.queryByPlaceholderText(/ask/i)).not.toBeOnTheScreen();
});

test('a question gets its answer and a link back to the read', async () => {
  await render(<AskScreen />);

  await ask(first.question);
  expect(screen.getAllByText(first.question)).toHaveLength(1);
  expect(screen.getByText(first.answer)).toBeOnTheScreen();
  expect(screen.queryByText(second.question)).not.toBeOnTheScreen();

  const chip = screen.getByRole('link', { name: `From the read: ${first.from}` });
  expect(StyleSheet.flatten(chip.props.style).minHeight).toBeGreaterThanOrEqual(44);
  await fireEvent.press(chip);
  expect(router.back).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByText('Ask something else'));
  expect(screen.getByText(second.question)).toBeOnTheScreen();
  expect(screen.getByText(third.question)).toBeOnTheScreen();
});

test('asking all three shows each once, in order, then nothing more to ask', async () => {
  await render(<AskScreen />);

  await ask(second.question);
  await fireEvent.press(screen.getByText('Ask something else'));
  await ask(first.question);
  await fireEvent.press(screen.getByText('Ask something else'));
  await ask(third.question);

  for (const { question, answer } of [first, second, third]) {
    expect(screen.getAllByText(question)).toHaveLength(1);
    expect(screen.getByText(answer)).toBeOnTheScreen();
  }
  const order = screen
    .getAllByTestId('asked')
    .map((bubble) => bubble.props.children as string);
  expect(order).toEqual([second.question, first.question, third.question]);
  expect(screen.queryByText('Ask something else')).not.toBeOnTheScreen();
});

test('a quick double tap asks the question once', async () => {
  await render(<AskScreen />);

  // Both taps land before the list re-renders.
  const button = screen.getByText(first.question);
  await act(async () => {
    void fireEvent.press(button);
    void fireEvent.press(button);
  });
  expect(screen.getAllByTestId('asked')).toHaveLength(1);
});

test('a pain question gets a calm stop, never advice', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'sore-or-hurt' });
  await render(<AskScreen />);
  const stop = READS['sore-or-hurt'].questions.find((question) => question.kind === 'stop')!;

  await ask(stop.question);
  expect(screen.getByText("Let's stop for now.")).toBeOnTheScreen();
  expect(screen.getByText(stop.answer)).toBeOnTheScreen();
  expect(screen.getByText(stop.urgent!)).toBeOnTheScreen();
  expect(screen.queryByText(/From the read/)).not.toBeOnTheScreen();
});

test('the coach takes a moment before answering, unless motion is reduced', async () => {
  mockReduceMotion = false;
  jest.useFakeTimers();
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'sore-or-hurt' });
  await render(<AskScreen />);
  const [question] = READS['sore-or-hurt'].questions;

  await ask(question.question);
  expect(screen.getByLabelText('Luna is typing')).toBeOnTheScreen();
  expect(screen.queryByText(question.answer)).not.toBeOnTheScreen();

  await act(async () => {
    jest.advanceTimersByTime(600);
  });
  expect(screen.queryByLabelText('Luna is typing')).not.toBeOnTheScreen();
  expect(screen.getByText(question.answer)).toBeOnTheScreen();
});

test('an unknown read says so instead of breaking', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'nope' });
  await render(<AskScreen />);
  expect(screen.getByText("That read isn't here.")).toBeOnTheScreen();
});
