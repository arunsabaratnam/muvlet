import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import {
  addDays,
  clockLabel,
  dayLabel,
  pastDayLabel,
  slotFor,
  timeOf,
  today,
  useToday,
  weekdayOf,
} from './dates';

test('11:59 PM belongs to that day', () => {
  expect(today(new Date(2026, 11, 7, 23, 59))).toBe('2026-12-07');
  expect(today(new Date(2026, 11, 8, 0, 1))).toBe('2026-12-08');
});

test('days add and subtract across months and years', () => {
  expect(addDays('2026-12-01', -1)).toBe('2026-11-30');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
});

test('slots follow the time of day', () => {
  const at = (h: number, m = 0) => slotFor(new Date(2026, 11, 7, h, m));
  expect(at(8)).toBe('breakfast');
  expect(at(10, 29)).toBe('breakfast');
  expect(at(10, 30)).toBe('lunch');
  expect(at(15, 30)).toBe('snack');
  expect(at(18)).toBe('dinner');
  expect(at(22)).toBe('snack');
});

test('times read as the clock does', () => {
  expect(timeOf(new Date(2026, 11, 7, 7, 5))).toBe('07:05');
  expect(clockLabel('15:30')).toBe('3:30');
  expect(clockLabel('08:10')).toBe('8:10');
  expect(clockLabel('00:15')).toBe('12:15');
  expect(clockLabel('12:40')).toBe('12:40');
});

test('labels say Today, Yesterday or the weekday', () => {
  expect(dayLabel('2026-12-07', '2026-12-07')).toBe('Today, Dec 7');
  expect(dayLabel('2026-12-06', '2026-12-07')).toBe('Yesterday, Dec 6');
  expect(dayLabel('2026-12-05', '2026-12-07')).toBe('Sat, Dec 5');
});

test("past days read Yesterday, the weekday and date, and the year when it isn't this one", () => {
  expect(pastDayLabel('2026-12-06', '2026-12-07')).toBe('Yesterday');
  expect(pastDayLabel('2026-12-05', '2026-12-07')).toBe('Sat, Dec 5');
  expect(pastDayLabel('2025-12-05', '2026-12-07')).toBe('Fri, Dec 5, 2025');
  expect(pastDayLabel('2026-12-31', '2027-01-01')).toBe('Yesterday');
  expect(weekdayOf('2026-12-01')).toBe('Tue');
});

function Probe() {
  return <Text>{useToday()}</Text>;
}

test('the current day moves on at midnight', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 7, 23, 59, 30));
  await render(<Probe />);
  expect(screen.getByText('2026-12-07')).toBeOnTheScreen();
  await act(async () => {
    jest.advanceTimersByTime(60_000);
  });
  expect(screen.getByText('2026-12-08')).toBeOnTheScreen();
  jest.useRealTimers();
});
