import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { colors } from '@/constants/theme';
import { contrastRatio } from '@/test/contrast';

import { askHref } from './links';
import ReadScreen from './read-screen';
import { READS, readingMinutes } from './reads';
import { ForYouProvider, useForYou } from './store';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({ id: 'bench-setup', from: 'for-you' })),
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
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'bench-setup', from: 'for-you' });
});

/** Shows what's saved, read and today's, to check the screen against. */
function SavedList() {
  const { saved, today, isRead } = useForYou();
  const card = today.kind === 'read' ? `${today.id}${today.done ? ' done' : ''}` : 'caught up';
  return (
    <>
      <Text>{`Saved: ${saved.join(',') || 'none'}`}</Text>
      <Text>{`Today: ${card}`}</Text>
      <Text>{`Read: ${isRead('first-session') ? 'yes' : 'no'}`}</Text>
    </>
  );
}

async function renderRead(params: Record<string, string>) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  await render(
    <ForYouProvider initial={{ day: { date: '2026-12-07', state: 'to-come', first: false } }}>
      <ReadScreen />
      <SavedList />
    </ForYouProvider>,
  );
}

test('shows the whole read, then one button to ask its coach', async () => {
  await renderRead({ id: 'bench-setup', from: 'for-you' });
  const read = READS['bench-setup'];

  expect(screen.getByText(`Axel · ${readingMinutes(read)} min read`)).toBeOnTheScreen();
  expect(screen.getByText(read.title)).toBeOnTheScreen();
  expect(screen.getByText(read.lead)).toBeOnTheScreen();
  for (const section of read.sections) {
    expect(screen.getByText(section.heading)).toBeOnTheScreen();
    expect(screen.getByText(section.body)).toBeOnTheScreen();
  }
  expect(screen.getByText('One thing to remember')).toBeOnTheScreen();
  expect(screen.getByText(read.remember)).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Ask Axel about this'));
  expect(router.push).toHaveBeenCalledWith(askHref('bench-setup'));
});

test('the bookmark saves and unsaves the read', async () => {
  await renderRead({ id: 'bench-setup', from: 'for-you' });
  const bookmark = screen.getByLabelText('Save this read');
  expect(bookmark).not.toBeSelected();

  await fireEvent.press(bookmark);
  expect(screen.getByText('Saved: bench-setup')).toBeOnTheScreen();
  expect(screen.getByLabelText('Save this read')).toBeSelected();

  await fireEvent.press(screen.getByLabelText('Save this read'));
  expect(screen.getByText('Saved: none')).toBeOnTheScreen();
});

test('sources show only when a read has them, and no reviewer line until there is one', async () => {
  await renderRead({ id: 'bench-setup', from: 'for-you' });
  expect(screen.queryByText('Sources')).not.toBeOnTheScreen();
  expect(screen.queryByText(/Reviewed by/)).not.toBeOnTheScreen();

  await renderRead({ id: 'protein', from: 'for-you' });
  expect(screen.queryByText(READS.protein.sources[0])).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Sources'));
  expect(screen.getByText(READS.protein.sources[0])).toBeOnTheScreen();
});

test('the back link names where the read was opened from', async () => {
  await renderRead({ id: 'protein', from: 'today' });
  expect(screen.getByText('Today')).toBeOnTheScreen();

  await renderRead({ id: 'protein', from: 'coach' });
  expect(screen.getByText('Sage')).toBeOnTheScreen();

  await renderRead({ id: 'protein', from: 'saved' });
  expect(screen.getByText('Saved')).toBeOnTheScreen();

  await renderRead({ id: 'protein' });
  expect(screen.getByText('For you')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('For you'));
  expect(router.back).toHaveBeenCalledTimes(1);
});

test("an unknown read says so instead of breaking", async () => {
  await renderRead({ id: 'nope' });
  const line = screen.getByText("That read isn't here.");
  expect(line).toBeOnTheScreen();
  const { color } = StyleSheet.flatten(line.props.style);
  expect(contrastRatio(color, colors.background)).toBeGreaterThanOrEqual(4.5);
  expect(screen.getByText('For you')).toBeOnTheScreen();
});

const layout = (y: number, height: number) => ({ nativeEvent: { layout: { x: 0, y, width: 390, height } } });

test("a read counts once its remember box comes into view", async () => {
  await renderRead({ id: 'first-session', from: 'today' });
  const scroll = screen.getByTestId('read-scroll');
  await fireEvent(scroll, 'layout', layout(0, 600));
  await fireEvent(screen.getByTestId('remember'), 'layout', layout(900, 80));
  expect(screen.getByText('Read: no')).toBeOnTheScreen();

  await fireEvent.scroll(scroll, {
    nativeEvent: {
      contentOffset: { x: 0, y: 400 },
      layoutMeasurement: { width: 390, height: 600 },
      contentSize: { width: 390, height: 1500 },
    },
  });
  expect(screen.getByText('Read: yes')).toBeOnTheScreen();
  // It was today's read, so today's card now shows it done.
  expect(screen.getByText('Today: first-session done')).toBeOnTheScreen();
});

test('a short read counts as soon as it opens', async () => {
  await renderRead({ id: 'first-session', from: 'today' });
  await fireEvent(screen.getByTestId('read-scroll'), 'layout', layout(0, 900));
  await fireEvent(screen.getByTestId('remember'), 'layout', layout(500, 80));
  expect(screen.getByText('Read: yes')).toBeOnTheScreen();
});
