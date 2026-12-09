import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';

import type { NativeSignIn } from '@/lib/auth/native-sign-in';

import { AuthProvider } from './auth-provider';
import { fakeAuth, fakeNativeSignIn, memoryLastUser, tokenFor } from './fake-auth';
import { SignInOptions } from './sign-in-options';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));

async function setup(native: NativeSignIn = fakeNativeSignIn(), fake = fakeAuth(), os = 'ios') {
  const calls: string[] = [];
  const app = renderRouter(
    {
      _layout: () => (
        <AuthProvider client={fake.client} native={native} lastUser={memoryLastUser()}>
          <Stack screenOptions={{ headerShown: false }} />
        </AuthProvider>
      ),
      index: () => (
        <SignInOptions
          os={os}
          consentRequired
          onSignedIn={() => calls.push('signedIn')}
          onEmail={() => calls.push('email')}
        />
      ),
      privacy: () => <Text>Privacy page</Text>,
    },
    { initialUrl: '/' },
  );
  await app;
  return { calls, fake, pathname: () => app.getPathname() };
}

const button = (name: string) => screen.getByRole('button', { name });
const consentBox = () => screen.getByRole('checkbox', { name: /Back up my health and fitness details/ });

test('the sign-in buttons wait for the consent box', async () => {
  const { calls } = await setup();
  expect(consentBox()).not.toBeChecked();
  for (const name of ['Continue with Apple', 'Continue with Google', 'Continue with email']) {
    expect(button(name)).toBeDisabled();
  }
  await fireEvent.press(consentBox());
  expect(consentBox()).toBeChecked();
  for (const name of ['Continue with Apple', 'Continue with Google', 'Continue with email']) {
    expect(button(name)).toBeEnabled();
  }
  await fireEvent.press(button('Continue with email'));
  expect(calls).toEqual(['email']);
});

test('Apple with consent signs in and records consent first', async () => {
  const { calls, fake } = await setup(fakeNativeSignIn({ apple: tokenFor('ada@example.com', 'Ada') }));
  await fireEvent.press(consentBox());
  await fireEvent.press(button('Continue with Apple'));
  await waitFor(() => expect(calls).toEqual(['signedIn']));
  expect(fake.users.get('ada@example.com')?.consent).toBe(1);
});

test('cancelling Apple returns quietly', async () => {
  const { calls } = await setup(fakeNativeSignIn({ apple: 'cancelled' }));
  await fireEvent.press(consentBox());
  await fireEvent.press(button('Continue with Apple'));
  await waitFor(() => expect(button('Continue with Apple')).toBeEnabled());
  expect(calls).toEqual([]);
  expect(screen.queryByText(/went wrong|offline/)).toBeNull();
});

test('a failed Google sign-in says why', async () => {
  const fake = fakeAuth();
  fake.failNext('signInWithIdToken:google', 'network');
  const { calls } = await setup(fakeNativeSignIn({ google: tokenFor('ada@example.com') }), fake);
  await fireEvent.press(consentBox());
  await fireEvent.press(button('Continue with Google'));
  expect(await screen.findByText("You're offline. Connect and try again.")).toBeOnTheScreen();
  expect(calls).toEqual([]);
  expect(button('Continue with Google')).toBeEnabled();
});

test('a double tap on Apple asks Apple once', async () => {
  let asked = 0;
  const native: NativeSignIn = {
    apple: async () => {
      asked++;
      return 'cancelled';
    },
    google: async () => 'cancelled',
  };
  await setup(native);
  await fireEvent.press(consentBox());
  const apple = button('Continue with Apple');
  const tap = { nativeEvent: {}, isDefaultPrevented: () => false, preventDefault() {}, stopPropagation() {} };
  await act(async () => {
    apple.props.onClick(tap);
    apple.props.onClick(tap);
  });
  expect(asked).toBe(1);
});

test('the privacy policy is a tap away', async () => {
  const { pathname } = await setup();
  await fireEvent.press(screen.getByRole('link', { name: 'Privacy Policy' }));
  expect(pathname()).toBe('/privacy');
});


test('an iPhone shows Apple, then Google', async () => {
  await setup();
  expect(button('Continue with Apple')).toBeOnTheScreen();
  expect(button('Continue with Google')).toBeOnTheScreen();
  const all = screen.getAllByRole('button');
  expect(all.indexOf(button('Continue with Apple'))).toBeLessThan(all.indexOf(button('Continue with Google')));
});

test('Android shows Google and no Apple', async () => {
  await setup(fakeNativeSignIn(), fakeAuth(), 'android');
  expect(button('Continue with Google')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Continue with Apple' })).toBeNull();
});

test('email is offered on both', async () => {
  await setup(fakeNativeSignIn(), fakeAuth(), 'android');
  expect(button('Continue with email')).toBeOnTheScreen();
});
