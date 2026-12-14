import { act, render, screen } from '@testing-library/react-native';
import { Profiler } from 'react';
import { Text } from 'react-native';

import { notifyChanged, useDbVersion } from './changes';

function Probe({ name, tables }: { name: string; tables: string[] }) {
  const version = useDbVersion(tables);
  return <Text>{`${name}:${version}`}</Text>;
}

test('a change re-renders only the screens that read that table', async () => {
  const renders = { sessions: 0, food: 0 };
  await render(
    <>
      <Profiler id="sessions" onRender={() => renders.sessions++}>
        <Probe name="sessions" tables={['workout_session', 'workout_set']} />
      </Profiler>
      <Profiler id="food" onRender={() => renders.food++}>
        <Probe name="food" tables={['log_entry']} />
      </Profiler>
    </>,
  );
  const before = { ...renders };
  await act(async () => notifyChanged(['workout_set']));
  expect(screen.getByText('sessions:1')).toBeOnTheScreen();
  expect(screen.getByText('food:0')).toBeOnTheScreen();
  expect(renders.sessions).toBe(before.sessions + 1);
  expect(renders.food).toBe(before.food);
});
