import { act, fireEvent, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { mealOn, quickItem, renderFood } from '../test-utils';

import { useDayLog, useFoodLog } from './store';

const DAY = '2026-12-07';

function Probe() {
  const log = useFoodLog();
  const { entries } = useDayLog(DAY);
  return (
    <>
      <Text>{`meals: ${entries.map((e) => e.name).join(', ') || 'none'}`}</Text>
      <Text>{`undo: ${log.lastDeleted?.name ?? 'nothing'}`}</Text>
      <Pressable onPress={() => log.add(mealOn('Oats', [quickItem('Oats', 300)]))}>
        <Text>add oats</Text>
      </Pressable>
      {entries.map((e) => (
        <Pressable key={e.id} onPress={() => log.remove(e.id, e.name)}>
          <Text>{`delete ${e.name}`}</Text>
        </Pressable>
      ))}
      <Pressable onPress={() => log.undo()}>
        <Text>undo</Text>
      </Pressable>
    </>
  );
}

const seed = [
  mealOn('Toast', [quickItem('Toast', 200)], { time: '08:00' }),
  mealOn('Soup', [quickItem('Soup', 300)], { time: '12:00' }),
];

test('adding a meal shows up in the day', async () => {
  await renderFood(<Probe />);
  expect(await screen.findByText('meals: none')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('add oats'));
  expect(await screen.findByText('meals: Oats')).toBeOnTheScreen();
});

test('deleting hides the meal and offers undo, which brings it back', async () => {
  await renderFood(<Probe />, { seed });
  await fireEvent.press(await screen.findByText('delete Toast'));
  expect(await screen.findByText('meals: Soup')).toBeOnTheScreen();
  expect(screen.getByText('undo: Toast')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('undo'));
  expect(await screen.findByText('meals: Toast, Soup')).toBeOnTheScreen();
  expect(screen.getByText('undo: nothing')).toBeOnTheScreen();
});

test('a second delete takes the undo slot, and undo restores only it', async () => {
  await renderFood(<Probe />, { seed });
  await fireEvent.press(await screen.findByText('delete Toast'));
  await fireEvent.press(await screen.findByText('delete Soup'));
  expect(await screen.findByText('undo: Soup')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('undo'));
  expect(await screen.findByText('meals: Soup')).toBeOnTheScreen();
});

test('undo goes away after 5 seconds', async () => {
  await renderFood(<Probe />, { seed });
  jest.useFakeTimers();
  await fireEvent.press(await screen.findByText('delete Toast'));
  expect(await screen.findByText('undo: Toast')).toBeOnTheScreen();
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(screen.getByText('undo: nothing')).toBeOnTheScreen();
  jest.useRealTimers();
});
