import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useState } from 'react';
import { Alert, Pressable, Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { useLeaveGuard } from './leave-guard';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
// expo-router's test helpers swap in Reanimated's plain mock, which lacks useReducedMotion.
Object.assign(Reanimated, { useReducedMotion: () => true });

const left = jest.fn();

/** A screen with something to change and save, guarded as the app's are. */
function Form() {
  const [changed, setChanged] = useState(false);
  const { allowLeave } = useLeaveGuard(changed, { onLeave: left });
  return (
    <>
      <Pressable onPress={() => setChanged(true)}>
        <Text>Change</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          allowLeave();
          router.back();
        }}>
        <Text>Save</Text>
      </Pressable>
    </>
  );
}

let alert: jest.SpyInstance;
beforeEach(() => {
  left.mockClear();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => alert.mockRestore());

async function openForm() {
  const app = renderRouter(
    {
      _layout: () => <Stack screenOptions={{ headerShown: false }} />,
      index: () => <Text>Home</Text>,
      form: Form,
    },
    { initialUrl: '/' },
  );
  await app;
  // A page only this test has.
  await act(async () => router.push('/form' as never));
  expect(await screen.findByText('Change')).toBeOnTheScreen();
  return { pathname: () => app.getPathname() };
}

const back = () => act(async () => router.back());
const answer = (text: string) => act(async () => alert.mock.calls[0][2].find((b: { text: string }) => b.text === text).onPress?.());

test('leaving untouched asks nothing, and tidies up once', async () => {
  const app = await openForm();
  await back();
  expect(app.pathname()).toBe('/');
  expect(alert).not.toHaveBeenCalled();
  expect(left).toHaveBeenCalledTimes(1);
});

test('leaving with a change asks first, and Keep editing stays', async () => {
  const app = await openForm();
  await fireEvent.press(screen.getByText('Change'));
  await back();
  expect(alert).toHaveBeenCalledWith('Discard changes?', expect.any(String), expect.any(Array));
  expect(app.pathname()).toBe('/form');
  await answer('Keep editing');
  expect(app.pathname()).toBe('/form');
  expect(left).not.toHaveBeenCalled();
});

test('Discard leaves, and tidies up once', async () => {
  const app = await openForm();
  await fireEvent.press(screen.getByText('Change'));
  await back();
  await answer('Discard');
  expect(app.pathname()).toBe('/');
  expect(left).toHaveBeenCalledTimes(1);
});

test('a save that worked leaves without asking', async () => {
  const app = await openForm();
  await fireEvent.press(screen.getByText('Change'));
  await fireEvent.press(screen.getByText('Save'));
  expect(app.pathname()).toBe('/');
  expect(alert).not.toHaveBeenCalled();
  expect(left).toHaveBeenCalledTimes(1);
});

/** A form inside a nested stack, as the logging sheet is: Log leaves for the root with dismissTo. */
function NestedForm() {
  const [changed, setChanged] = useState(false);
  const { allowLeave } = useLeaveGuard(changed, { onLeave: left });
  return (
    <>
      <Pressable onPress={() => setChanged(true)}>
        <Text>Change</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          allowLeave();
          router.dismissTo('/');
        }}>
        <Text>Log</Text>
      </Pressable>
    </>
  );
}

async function openNestedForm() {
  const app = renderRouter(
    {
      _layout: () => <Stack screenOptions={{ headerShown: false }} />,
      index: () => <Text>Home</Text>,
      'log/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
      'log/form': NestedForm,
    },
    { initialUrl: '/' },
  );
  await app;
  await act(async () => router.push('/log/form' as never));
  expect(await screen.findByText('Change')).toBeOnTheScreen();
  return { pathname: () => app.getPathname() };
}

test('in a nested stack, a log that worked leaves for the root without asking', async () => {
  const app = await openNestedForm();
  await fireEvent.press(screen.getByText('Change'));
  await fireEvent.press(screen.getByText('Log'));
  expect(app.pathname()).toBe('/');
  expect(alert).not.toHaveBeenCalled();
  expect(left).toHaveBeenCalledTimes(1);
});

test('in a nested stack, Discard after leaving for the root gets there', async () => {
  const app = await openNestedForm();
  await fireEvent.press(screen.getByText('Change'));
  await act(async () => router.dismissTo('/'));
  expect(alert).toHaveBeenCalled();
  expect(app.pathname()).toBe('/log/form');
  await answer('Discard');
  expect(app.pathname()).toBe('/');
  expect(left).toHaveBeenCalledTimes(1);
});
