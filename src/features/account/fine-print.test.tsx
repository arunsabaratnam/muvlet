import { Stack } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { AgreeFinePrint } from './fine-print';
import { PrivacyScreen } from './privacy-screen';
import { TermsScreen } from './terms-screen';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));

async function start() {
  const app = renderRouter(
    {
      _layout: () => <Stack screenOptions={{ headerShown: false }} />,
      index: () => <AgreeFinePrint />,
      terms: TermsScreen,
      privacy: PrivacyScreen,
    },
    { initialUrl: '/' },
  );
  await app;
  return { pathname: () => app.getPathname() };
}

const AGREEMENT = "By continuing you agree to the Terms of Use and Muvlet's Privacy Policy.";

test('the agreement reads as one sentence', async () => {
  await start();
  expect(screen.getByText(AGREEMENT)).toBeOnTheScreen();
});

test("Terms of Use opens muvlet's own terms, marked draft", async () => {
  const app = await start();
  await fireEvent.press(screen.getByRole('link', { name: 'Terms of Use' }));
  expect(app.pathname()).toBe('/terms');
  expect(screen.getByText(/^Draft/)).toBeOnTheScreen();
  expect(screen.getByText('Not medical advice')).toBeOnTheScreen();
});

test('Privacy Policy opens the privacy policy', async () => {
  const app = await start();
  await fireEvent.press(screen.getByRole('link', { name: 'Privacy Policy' }));
  expect(app.pathname()).toBe('/privacy');
});
