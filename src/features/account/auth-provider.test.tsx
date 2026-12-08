import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import type { NativeSignIn } from '@/lib/auth/native-sign-in';

import { AuthProvider, maySync, useAuth, type Auth } from './auth-provider';
import { fakeAuth, fakeNativeSignIn, memoryLastUser, tokenFor } from './fake-auth';

/** Renders the provider with a probe that shows its state as text and records every state seen. */
function renderAuth({
  fake = fakeAuth(),
  native = fakeNativeSignIn(),
  lastUser = memoryLastUser(),
}: { fake?: ReturnType<typeof fakeAuth>; native?: NativeSignIn; lastUser?: ReturnType<typeof memoryLastUser> } = {}) {
  const seen: string[] = [];
  let auth!: Auth;
  function Probe() {
    auth = useAuth();
    const text =
      auth.status === 'signedIn'
        ? `signedIn ${auth.user.email} consent:${auth.consent}`
        : auth.status === 'expired'
          ? `expired ${auth.email}`
          : auth.status;
    seen.push(text);
    return <Text testID="auth">{text}</Text>;
  }
  render(
    <AuthProvider client={fake.client} native={native} lastUser={lastUser}>
      <Probe />
    </AuthProvider>,
  );
  return { fake, lastUser, seen, auth: () => auth };
}

const shown = () => screen.getByTestId('auth').props.children as string;
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

test('starts as a guest with no session', async () => {
  renderAuth();
  await waitFor(() => expect(shown()).toBe('guest'));
});

test('starts signed in with a stored session', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  renderAuth({ fake });
  await waitFor(() => expect(shown()).toBe('signedIn ada@example.com consent:given'));
});

test('a session the server ended reads as expired, keeping who it was', async () => {
  const fake = fakeAuth();
  fake.addUser('ada@example.com', { password: 'correct-horse-9', consent: 1 });
  const { auth } = renderAuth({ fake });
  await waitFor(() => expect(shown()).toBe('guest'));
  await act(async () => {
    await auth().signIn('ada@example.com', 'correct-horse-9');
  });
  expect(shown()).toBe('signedIn ada@example.com consent:given');
  await act(async () => fake.endSession());
  await settle();
  expect(shown()).toBe('expired ada@example.com');
});

test('a network failure keeps the person signed in', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com');
  fake.consentReadFails();
  renderAuth({ fake });
  // Offline at launch: still signed in, and not stuck behind a consent screen it can't save.
  await waitFor(() => expect(shown()).toBe('signedIn ada@example.com consent:unknown'));
});

const ada = { id: 'user-1', email: 'ada@example.com' };

test('opening the app offline with a session that needs refreshing stays signed in', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  fake.goOffline();
  renderAuth({ fake, lastUser: memoryLastUser(ada) });
  await waitFor(() => expect(shown()).toBe('signedIn ada@example.com consent:unknown'));
});

test("an offline launch doesn't wait out Supabase's retries", async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  fake.goOffline('hangs');
  renderAuth({ fake, lastUser: memoryLastUser(ada) });
  await waitFor(() => expect(shown()).toBe('signedIn ada@example.com consent:unknown'), { timeout: 4000 });
});

test('back online, consent is read again', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com');
  fake.goOffline();
  renderAuth({ fake, lastUser: memoryLastUser(ada) });
  await waitFor(() => expect(shown()).toBe('signedIn ada@example.com consent:unknown'));
  await act(async () => fake.backOnline());
  await settle();
  await waitFor(() => expect(shown()).toBe('signedIn ada@example.com consent:needed'));
});

test('offline with no one remembered recovers when the session refreshes', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  fake.goOffline();
  renderAuth({ fake });
  await waitFor(() => expect(shown()).toBe('expired null'));
  await act(async () => fake.backOnline());
  await settle();
  await waitFor(() => expect(shown()).toBe('signedIn ada@example.com consent:given'));
});

test('consent that could not be read is unknown, and blocks nothing', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  fake.consentReadFails();
  const { auth } = renderAuth({ fake });
  await waitFor(() => expect(shown()).toBe('signedIn ada@example.com consent:unknown'));
  expect(maySync(auth())).toBe(false);
});

test('maySync only once consent is given', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  const { auth } = renderAuth({ fake });
  await waitFor(() => expect(shown()).toBe('signedIn ada@example.com consent:given'));
  expect(maySync(auth())).toBe(true);
});

test('a failed consent save leaves consent needed', async () => {
  const { auth, fake } = renderAuth({ native: fakeNativeSignIn({ apple: tokenFor('new@example.com') }) });
  await waitFor(() => expect(shown()).toBe('guest'));
  fake.failNext('recordConsent', 'network');
  await act(async () => {
    expect(await auth().signInWithApple({ consent: true })).toEqual({ ok: true, consent: 'needed' });
  });
  expect(shown()).toBe('signedIn new@example.com consent:needed');
});

test('a recovery code means a new password must be set, until it is', async () => {
  const fake = fakeAuth();
  fake.addUser('ada@example.com', { password: 'correct-horse-9', consent: 1 });
  const { auth } = renderAuth({ fake });
  await waitFor(() => expect(shown()).toBe('guest'));
  await act(async () => {
    await auth().sendCode('ada@example.com', 'recovery');
  });
  await act(async () => {
    await auth().verifyCode('ada@example.com', fake.codes.get('ada@example.com')!, 'recovery');
  });
  expect(auth()).toMatchObject({ status: 'signedIn', mustSetPassword: true });
  await act(async () => {
    await auth().setPassword('battery-staple-7');
  });
  expect(auth()).toMatchObject({ status: 'signedIn', mustSetPassword: false });
});

test('a new account with no consent needs it', async () => {
  const { auth } = renderAuth({ native: fakeNativeSignIn({ apple: tokenFor('new@example.com') }) });
  await waitFor(() => expect(shown()).toBe('guest'));
  await act(async () => {
    expect(await auth().signInWithApple()).toEqual({ ok: true, consent: 'needed' });
  });
  expect(shown()).toBe('signedIn new@example.com consent:needed');
});

test('signing in with consent ticked records it first', async () => {
  const fake = fakeAuth();
  const { auth, seen } = renderAuth({ fake, native: fakeNativeSignIn({ google: tokenFor('new@example.com') }) });
  await waitFor(() => expect(shown()).toBe('guest'));
  await act(async () => {
    await auth().signInWithGoogle({ consent: true });
  });
  await settle();
  expect(shown()).toBe('signedIn new@example.com consent:given');
  expect(seen).not.toContain('signedIn new@example.com consent:needed'); // no consent screen flash
  expect(fake.calls.indexOf('recordConsent')).toBeGreaterThan(fake.calls.indexOf('signInWithIdToken:google'));
});

test('signing out returns to guest and forgets the person', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  const lastUser = memoryLastUser({ id: 'user-1', email: 'ada@example.com' });
  const { auth } = renderAuth({ fake, lastUser });
  await waitFor(() => expect(shown()).toBe('signedIn ada@example.com consent:given'));
  await act(async () => {
    await auth().signOut();
  });
  await settle();
  expect(shown()).toBe('guest');
  expect(lastUser.value()).toBeNull();
});

test('deleting the account returns to guest', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  const { auth } = renderAuth({ fake });
  await waitFor(() => expect(shown()).toMatch(/^signedIn/));
  await act(async () => {
    expect(await auth().deleteAccount()).toEqual({ ok: true });
  });
  await settle();
  expect(shown()).toBe('guest');
  expect(fake.users.has('ada@example.com')).toBe(false);
});

test('a failed delete keeps the person signed in', async () => {
  const fake = fakeAuth();
  fake.signedInAs('ada@example.com', { consent: 1 });
  fake.failNext('deleteAccount', 'network');
  const { auth } = renderAuth({ fake });
  await waitFor(() => expect(shown()).toMatch(/^signedIn/));
  await act(async () => {
    expect(await auth().deleteAccount()).toEqual({ ok: false, error: 'network' });
  });
  expect(shown()).toBe('signedIn ada@example.com consent:given');
});

test('a remembered person with no session on launch is expired', async () => {
  renderAuth({ lastUser: memoryLastUser({ id: 'user-1', email: 'ada@example.com' }) });
  await waitFor(() => expect(shown()).toBe('expired ada@example.com'));
});

test('cancelling Apple changes nothing', async () => {
  const { auth, fake } = renderAuth();
  await waitFor(() => expect(shown()).toBe('guest'));
  await act(async () => {
    expect(await auth().signInWithApple({ consent: true })).toEqual({ ok: false, error: 'cancelled' });
  });
  expect(shown()).toBe('guest');
  expect(fake.calls).toEqual([]);
});

test('Apple on Android signs in through the web flow', async () => {
  const { auth, fake } = renderAuth({ native: fakeNativeSignIn({ apple: 'use_web' }) });
  await waitFor(() => expect(shown()).toBe('guest'));
  await act(async () => {
    await auth().signInWithApple();
  });
  expect(fake.calls).toContain('signInWithAppleWeb');
  expect(shown()).toBe('signedIn apple-web@example.com consent:needed');
});

test('a sign-in that throws comes back as an error, not a crash', async () => {
  const { auth } = renderAuth({ native: fakeNativeSignIn({ google: new Error('Google sign-in is not set up') }) });
  await waitFor(() => expect(shown()).toBe('guest'));
  await act(async () => {
    expect(await auth().signInWithGoogle()).toEqual({ ok: false, error: 'unknown' });
  });
  expect(shown()).toBe('guest');
});

test('a verified sign-up code signs in, recording consent when asked', async () => {
  const fake = fakeAuth();
  const { auth } = renderAuth({ fake });
  await waitFor(() => expect(shown()).toBe('guest'));
  await act(async () => {
    await auth().signUp('new@example.com', 'correct-horse-9', null);
  });
  expect(shown()).toBe('guest'); // no session until the code
  await act(async () => {
    expect(await auth().verifyCode('new@example.com', fake.codes.get('new@example.com')!, 'signup', { consent: true })).toEqual({
      ok: true,
      consent: 'given',
    });
  });
  expect(shown()).toBe('signedIn new@example.com consent:given');
});
