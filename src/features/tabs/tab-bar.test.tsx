import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';

import { hidesTabBar, TabBar } from './tab-bar';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

const ROUTES = [
  { key: 'today-1', name: 'today', title: 'Today' },
  { key: 'workouts-1', name: 'workouts', title: 'Workouts' },
  { key: 'form-check-1', name: 'form-check', title: 'Form check' },
  { key: 'food-1', name: 'food', title: 'Food' },
  { key: 'progress-1', name: 'progress', title: 'Progress' },
];

function setup(index = 0, defaultPrevented = false) {
  const navigation = {
    emit: jest.fn(() => ({ defaultPrevented })),
    navigate: jest.fn(),
  };
  const props = {
    state: { index, routes: ROUTES.map(({ key, name }) => ({ key, name })) },
    descriptors: Object.fromEntries(
      ROUTES.map(({ key, title }) => [key, { options: { title } }]),
    ),
    navigation,
    insets: { top: 0, right: 0, bottom: 34, left: 0 },
  } as unknown as ComponentProps<typeof TabBar>;
  return { navigation, props };
}

test('names every tab and marks the open one', async () => {
  const { props } = setup(1);
  await render(<TabBar {...props} />);

  for (const { title } of ROUTES) {
    expect(screen.getByRole('tab', { name: title })).toBeOnTheScreen();
  }
  expect(screen.getByRole('tab', { name: 'Workouts' })).toBeSelected();
  expect(screen.getByRole('tab', { name: 'Today' })).not.toBeSelected();
});

test('Form check is a raised button with no label under it', async () => {
  const { props } = setup();
  await render(<TabBar {...props} />);

  expect(screen.getByRole('tab', { name: 'Form check' })).toBeOnTheScreen();
  expect(screen.queryByText('Form check')).not.toBeOnTheScreen();
});

test('pressing another tab goes to it', async () => {
  const { navigation, props } = setup();
  await render(<TabBar {...props} />);

  fireEvent.press(screen.getByRole('tab', { name: 'Food' }));

  expect(navigation.emit).toHaveBeenCalledWith({
    type: 'tabPress',
    target: 'food-1',
    canPreventDefault: true,
  });
  expect(navigation.navigate).toHaveBeenCalledWith('food', undefined);
});

test('pressing the open tab stays put', async () => {
  const { navigation, props } = setup();
  await render(<TabBar {...props} />);

  fireEvent.press(screen.getByRole('tab', { name: 'Today' }));

  expect(navigation.emit).toHaveBeenCalled();
  expect(navigation.navigate).not.toHaveBeenCalled();
});

test('a screen can stop the tab press', async () => {
  const { navigation, props } = setup(0, true);
  await render(<TabBar {...props} />);

  fireEvent.press(screen.getByRole('tab', { name: 'Food' }));

  expect(navigation.navigate).not.toHaveBeenCalled();
});

describe('screens with a pinned button hide the tab bar', () => {
  /** The tabs' state with Food open on `screens`, the last one showing. */
  const onFood = (...screens: string[]) =>
    ({
      index: 3,
      routes: ROUTES.map(({ key, name }) =>
        name === 'food'
          ? { key, name, state: { index: screens.length - 1, routes: screens.map((s) => ({ key: s, name: s })) } }
          : { key, name },
      ),
    }) as unknown as ComponentProps<typeof TabBar>['state'];

  test('Goal & diet, Your details and a recipe hide it; Food and its other pages keep it', () => {
    expect(hidesTabBar(onFood('index', 'history', 'goal'))).toBe(true);
    expect(hidesTabBar(onFood('index', 'history', 'goal', 'details'))).toBe(true);
    expect(hidesTabBar(onFood('index', 'ideas', 'recipe/[id]'))).toBe(true);
    expect(hidesTabBar(onFood('index'))).toBe(false);
    expect(hidesTabBar(onFood('index', 'history'))).toBe(false);
    expect(hidesTabBar(onFood('index', 'meal/[id]'))).toBe(false);
    // Before Food's own stack has started.
    expect(hidesTabBar(setup(3).props.state)).toBe(false);
  });

  test('hides on form check setup, session, summary and guide; shows on the library', () => {
    const onFormCheck = (...screens: string[]) =>
      ({
        index: 2,
        routes: ROUTES.map(({ key, name }) =>
          name === 'form-check'
            ? { key, name, state: { index: screens.length - 1, routes: screens.map((s) => ({ key: s, name: s })) } }
            : { key, name },
        ),
      }) as unknown as ComponentProps<typeof TabBar>['state'];
    expect(hidesTabBar(onFormCheck('index'))).toBe(false);
    expect(hidesTabBar(onFormCheck('index', '[move]'))).toBe(true);
    expect(hidesTabBar(onFormCheck('index', '[move]', 'session/[move]'))).toBe(true);
    expect(hidesTabBar(onFormCheck('index', '[move]', 'session/[move]', 'summary/[move]'))).toBe(true);
    expect(hidesTabBar(onFormCheck('index', 'guide/[move]'))).toBe(true);
  });

  test('the bar draws nothing while hidden', async () => {
    const { props } = setup(3);
    await render(<TabBar {...props} state={onFood('index', 'goal')} />);
    expect(screen.queryByRole('tab', { name: 'Food' })).toBeNull();
  });
});
