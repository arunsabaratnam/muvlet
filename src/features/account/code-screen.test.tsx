import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import type { CodeType } from '@/lib/auth/types';

import { AuthProvider } from './auth-provider';
import { CodeScreen, digitsOf } from './code-screen';
import { ERROR_TEXT } from './errors';
import { fakeAuth, fakeNativeSignIn, memoryLastUser } from './fake-auth';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));

const EMAIL = 'ada@example.com';

async function setup(type: CodeType = 'signup') {
  const fake = fakeAuth();
  await fake.client.signUp(EMAIL, 'correct-horse-9', null); // a code is on its way
  const verified = jest.fn();
  await renderRouter(
    {
      _layout: () => (
        <AuthProvider client={fake.client} native={fakeNativeSignIn()} lastUser={memoryLastUser()}>
          <Stack screenOptions={{ headerShown: false }} />
        </AuthProvider>
      ),
      index: () => <CodeScreen email={EMAIL} type={type} consent onVerified={verified} />,
    },
    { initialUrl: '/' },
  );
  return { fake, verified, code: () => fake.codes.get(EMAIL)! };
}

const input = () => screen.getByLabelText('8-digit code');

test('digitsOf keeps the first 8 digits and drops everything else', () => {
  expect(digitsOf('1234 5678')).toBe('12345678');
  expect(digitsOf('1234-5678')).toBe('12345678');
  expect(digitsOf(' 123456789 ')).toBe('12345678');
  expect(digitsOf('code: 12')).toBe('12');
  expect(digitsOf('abc')).toBe('');
});

test('says where the code went and how long it lasts', async () => {
  await setup();
  expect(screen.getByText(`Enter the 8-digit code we sent to ${EMAIL}. It works for 15 minutes.`)).toBeOnTheScreen();
});

test('a pasted code with spaces verifies', async () => {
  const { fake, verified, code } = await setup();
  await fireEvent.changeText(input(), `${code().slice(0, 4)} ${code().slice(4)}`);
  await waitFor(() => expect(verified).toHaveBeenCalledTimes(1));
  expect(fake.users.get(EMAIL)?.consent).toBe(1); // consent carried from Save your plan
});

test('a wrong code says so and keeps the screen', async () => {
  const { verified } = await setup();
  await fireEvent.changeText(input(), '00000000');
  expect(await screen.findByText(ERROR_TEXT.invalid_code)).toBeOnTheScreen();
  expect(verified).not.toHaveBeenCalled();
  expect(input().props.value).toBe(''); // cleared for another try
});

test('fewer than 8 digits waits', async () => {
  const { fake } = await setup();
  await fireEvent.changeText(input(), '1234');
  expect(fake.calls).not.toContain('verifyCode');
});

test('sending a new code waits a minute', async () => {
  jest.useFakeTimers();
  try {
    const { fake } = await setup();
    // A code was just sent, so the first minute waits too.
    expect(screen.getByRole('button', { name: /Send a new code in 1:00/ })).toBeDisabled();
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    expect(screen.getByRole('button', { name: /Send a new code in 0:30/ })).toBeDisabled();
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Send a new code' }));
    expect(fake.calls.filter((call) => call === 'sendCode')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Send a new code in 1:00/ })).toBeDisabled();
  } finally {
    jest.useRealTimers();
  }
});
