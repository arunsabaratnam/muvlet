import { createHash } from 'node:crypto';

import * as AppleAuthentication from 'expo-apple-authentication';
import { GoogleOneTapSignIn, type OneTapResponse } from 'react-native-nitro-google-signin';

import { makeNonce, nativeSignInFor } from './native-sign-in';

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const appleSignIn = jest.mocked(AppleAuthentication.signInAsync);
const google = jest.mocked(GoogleOneTapSignIn);

const savedEnv = { ...process.env };
beforeEach(() => {
  jest.clearAllMocks();
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://abc.supabase.co';
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_x';
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web.apps.googleusercontent.com';
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'ios.apps.googleusercontent.com';
});
afterAll(() => {
  process.env = savedEnv;
});

const appleCredential = (fullName: { givenName: string | null; familyName: string | null } | null) =>
  ({ identityToken: 'apple.id.token', fullName }) as unknown as AppleAuthentication.AppleAuthenticationCredential;
const googleSuccess = (idToken: string, name: string | null = 'Grace Hopper') =>
  ({
    type: 'success',
    data: { idToken, user: { id: '1', email: 'g@example.com', name, givenName: null, familyName: null, photo: null } },
  }) as unknown as OneTapResponse;

test('a nonce is 32 random bytes, kept raw, with its SHA-256 for the provider', async () => {
  const { raw, hashed } = await makeNonce();
  expect(raw).toMatch(/^[0-9a-f]{64}$/);
  expect(hashed).toBe(sha256(raw));
  expect((await makeNonce()).raw).not.toBe(raw);
});

test('the nonce sent to Apple is the SHA-256 of the one kept for Supabase', async () => {
  appleSignIn.mockResolvedValueOnce(appleCredential(null));
  const result = await nativeSignInFor('ios').apple();
  if (typeof result === 'string') throw new Error(`expected a token, got ${result}`);
  expect(result.token).toBe('apple.id.token');
  expect(appleSignIn).toHaveBeenCalledWith(expect.objectContaining({ nonce: sha256(result.rawNonce) }));
});

test('cancelling Apple is cancelled, not an error', async () => {
  // The stand-in rejects with ERR_REQUEST_CANCELED, as Apple does when the sheet is closed.
  await expect(nativeSignInFor('ios').apple()).resolves.toBe('cancelled');
});

test('Apple is not offered on Android', async () => {
  await expect(nativeSignInFor('android').apple()).rejects.toThrow('only on iPhone');
  expect(appleSignIn).not.toHaveBeenCalled();
});

test("Apple's name arrives as one string, or nothing", async () => {
  appleSignIn.mockResolvedValueOnce(appleCredential({ givenName: 'Ada', familyName: 'Lovelace' }));
  expect(await nativeSignInFor('ios').apple()).toMatchObject({ name: 'Ada Lovelace' });
  appleSignIn.mockResolvedValueOnce(appleCredential({ givenName: null, familyName: null }));
  expect(await nativeSignInFor('ios').apple()).toMatchObject({ name: null });
});

test('Google gets a fresh nonce each time, and Supabase gets the raw one', async () => {
  google.signIn.mockResolvedValueOnce(googleSuccess('google.one')).mockResolvedValueOnce(googleSuccess('google.two'));
  const first = await nativeSignInFor('ios').google();
  const second = await nativeSignInFor('ios').google();
  if (typeof first === 'string' || typeof second === 'string') throw new Error('expected tokens');
  const nonces = google.configure.mock.calls.map(([params]) => params.nonce);
  expect(nonces).toEqual([sha256(first.rawNonce), sha256(second.rawNonce)]);
  expect(nonces[0]).not.toBe(nonces[1]);
  expect(google.configure).toHaveBeenCalledWith(
    expect.objectContaining({ webClientId: 'web.apps.googleusercontent.com', iosClientId: 'ios.apps.googleusercontent.com' }),
  );
});

test('Google with no saved account offers to create one', async () => {
  google.signIn.mockResolvedValueOnce({ type: 'noSavedCredentialFound', data: null });
  google.createAccount.mockResolvedValueOnce(googleSuccess('google.new'));
  expect(await nativeSignInFor('ios').google()).toMatchObject({ token: 'google.new', name: 'Grace Hopper' });
});

test('closing the Google sheet is cancelled', async () => {
  await expect(nativeSignInFor('ios').google()).resolves.toBe('cancelled');
});

test('Google before it is set up says so', async () => {
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  await expect(nativeSignInFor('ios').google()).rejects.toThrow('EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID');
});
