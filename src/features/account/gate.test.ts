import type { AuthState } from './auth-provider';
import { routesFor, type Open } from './gate';

const user = { id: 'user-1', email: 'ada@example.com', name: null };
const signedIn = (consent: 'given' | 'needed' | 'unknown', mustSetPassword = false): AuthState => ({
  status: 'signedIn',
  user,
  consent,
  mustSetPassword,
});
const only = (open: Partial<Open>): Open => ({
  welcome: false,
  onboarding: false,
  signIn: false,
  newPassword: false,
  consent: false,
  app: false,
  ...open,
});

test.each<[string, AuthState, boolean, Open]>([
  ['loading: nothing, under the splash', { status: 'loading' }, true, only({})],
  ['signed out: Welcome, onboarding and Sign in', { status: 'guest' }, false, only({ welcome: true, onboarding: true, signIn: true })],
  ['signed out on a phone that finished onboarding: the same', { status: 'guest' }, true, only({ welcome: true, onboarding: true, signIn: true })],
  ['expired: Sign in only', { status: 'expired', email: 'ada@example.com' }, true, only({ signIn: true })],
  ['consent needed: the consent screen only', signedIn('needed'), true, only({ consent: true })],
  ['a new password to set: that screen only', signedIn('given', true), true, only({ newPassword: true })],
  ['a new password comes before consent', signedIn('needed', true), true, only({ newPassword: true })],
  ['signed in, onboarding not finished here: onboarding', signedIn('given'), false, only({ onboarding: true })],
  ['signed in and finished: the app', signedIn('given'), true, only({ app: true })],
  ['consent unknown (offline) blocks nothing', signedIn('unknown'), true, only({ app: true })],
])('%s', (_name, auth, finished, expected) => {
  expect(routesFor(auth, finished)).toEqual(expected);
});
