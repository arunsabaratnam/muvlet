import { router, Stack, Tabs } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { TabBar } from './tab-bar';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
// expo-router's test helpers swap in Reanimated's plain mock, which lacks useReducedMotion.
Object.assign(Reanimated, { useReducedMotion: () => true });

test('opening Goal & diet hides the tab bar, and going back brings it back', async () => {
  const app = renderRouter(
    {
      _layout: () => <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }} />,
      'food/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
      'food/index': () => <Text>Food home</Text>,
      'food/goal': () => <Text>Goal and diet</Text>,
    },
    { initialUrl: '/food' },
  );
  await app;
  expect(screen.getByRole('tab', { name: 'food' })).toBeOnTheScreen();
  await act(async () => router.push('/food/goal'));
  expect(await screen.findByText('Goal and diet')).toBeOnTheScreen();
  expect(screen.queryByRole('tab', { name: 'food' })).toBeNull();
  await act(async () => router.back());
  expect(screen.getByRole('tab', { name: 'food' })).toBeOnTheScreen();
});
