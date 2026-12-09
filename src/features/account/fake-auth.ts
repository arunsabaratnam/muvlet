/**
 * An in-memory AuthClient for tests, following the same rules as Supabase Auth as the app sees
 * them (codes, confirmations, sessions, consent). Never imported by the app, like test-db.ts.
 */
import type { IdToken, NativeSignIn } from '@/lib/auth/native-sign-in';
import type { AuthClient, AuthErrorCode, AuthEvent, AuthResult, Session, SessionRead } from '@/lib/auth/types';

import type { LastUserStore } from './auth-provider';

type FakeUser = {
  id: string;
  email: string;
  password: string | null;
  name: string | null;
  confirmed: boolean;
  consent: number | null;
};

const OK: AuthResult = { ok: true };
const fail = (error: AuthErrorCode): AuthResult => ({ ok: false, error });

export function fakeAuth() {
  const users = new Map<string, FakeUser>();
  const codes = new Map<string, string>();
  const listeners = new Set<(session: Session | null, event: AuthEvent) => void>();
  const failures = new Map<string, AuthErrorCode>();
  /** Every call, in order, for tests that check what happened first. */
  const calls: string[] = [];
  let current: FakeUser | null = null;
  let codeCount = 0;
  let consentReadFails = false;
  let offline: 'answers' | 'hangs' | null = null;
  const waiting: ((read: SessionRead) => void)[] = [];

  const session = (): Session | null =>
    current ? { user: { id: current.id, email: current.email, name: current.name } } : null;
  const emit = (event: AuthEvent) => listeners.forEach((listener) => listener(session(), event));
  const startSession = (user: FakeUser) => {
    current = user;
    emit('signed_in');
  };
  const newCode = (email: string) => {
    codeCount++;
    codes.set(email, String(12345670 + codeCount).slice(-8));
  };
  const addUser = (email: string, fields: Partial<FakeUser> = {}) => {
    const user: FakeUser = {
      id: `user-${users.size + 1}`,
      email,
      password: null,
      name: null,
      confirmed: true,
      consent: null,
      ...fields,
    };
    users.set(email, user);
    return user;
  };
  /** Runs `body` unless the test asked this method to fail once. */
  const run = async (method: string, body: () => AuthResult | Promise<AuthResult>) => {
    calls.push(method);
    const failure = failures.get(method);
    if (failure) {
      failures.delete(method);
      return fail(failure);
    }
    return body();
  };

  const client: AuthClient = {
    async getSession(): Promise<SessionRead> {
      // Offline, a stored session can't be refreshed: Supabase says so after its retries, or the
      // retries are still going ("hangs").
      if (offline && current) {
        if (offline === 'answers') return { status: 'offline' };
        return new Promise((resolve) => waiting.push(resolve));
      }
      const now = session();
      return now ? { status: 'session', session: now } : { status: 'none' };
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    signUp(email, password, name) {
      return run('signUp', () => {
        if (password.length < 8) return fail('weak_password');
        if (users.get(email)?.confirmed) return fail('email_taken');
        addUser(email, { password, name, confirmed: false });
        newCode(email);
        return OK;
      });
    },
    sendCode(email) {
      return run('sendCode', () => {
        newCode(email);
        return OK;
      });
    },
    verifyCode(email, code) {
      return run('verifyCode', () => {
        const user = users.get(email);
        if (!user || codes.get(email) !== code) return fail('invalid_code');
        user.confirmed = true;
        codes.delete(email);
        startSession(user);
        return OK;
      });
    },
    signIn(email, password) {
      return run('signIn', () => {
        const user = users.get(email);
        if (!user || user.password !== password) return fail('invalid_credentials');
        // Supabase says so only once the password is right.
        if (!user.confirmed) return fail('not_confirmed');
        startSession(user);
        return OK;
      });
    },
    signInWithIdToken(provider, token, _rawNonce, name) {
      return run(`signInWithIdToken:${provider}`, () => {
        // Tokens in tests are just the email they sign in as.
        const user = users.get(token) ?? addUser(token, { name });
        startSession(user);
        return OK;
      });
    },
    signInWithAppleWeb() {
      return run('signInWithAppleWeb', () => {
        startSession(users.get('apple-web@example.com') ?? addUser('apple-web@example.com'));
        return OK;
      });
    },
    setPassword(password) {
      return run('setPassword', () => {
        if (!current) return fail('unknown');
        if (password.length < 8) return fail('weak_password');
        current.password = password;
        return OK;
      });
    },
    async consentVersion() {
      calls.push('consentVersion');
      if (consentReadFails) throw Object.assign(new Error('offline'), { name: 'AuthRetryableFetchError' });
      return current?.consent ?? null;
    },
    recordConsent(version) {
      return run('recordConsent', () => {
        if (!current) return fail('unknown');
        current.consent = version;
        return OK;
      });
    },
    async signOut() {
      calls.push('signOut');
      current = null;
      emit('signed_out');
    },
    deleteAccount() {
      return run('deleteAccount', () => {
        if (!current) return fail('unknown');
        users.delete(current.email);
        current = null;
        emit('signed_out');
        return OK;
      });
    },
  };

  return {
    client,
    users,
    codes,
    calls,
    /** A person who already has an account. */
    addUser,
    /** Start the test already signed in, as if a session was stored on this phone. */
    signedInAs(email: string, fields: Partial<FakeUser> = {}) {
      current = users.get(email) ?? addUser(email, fields);
    },
    /** Supabase ended the session itself (revoked, or the account deleted on another phone). */
    endSession() {
      current = null;
      emit('signed_out');
    },
    /** The next call to `method` fails with `error`. */
    failNext(method: string, error: AuthErrorCode) {
      failures.set(method, error);
    },
    /** The phone is offline: the stored session can't be refreshed until `backOnline()`. */
    goOffline(how: 'answers' | 'hangs' = 'answers') {
      offline = how;
      consentReadFails = true;
    },
    /** The network is back: the session refreshes, as Supabase's auto-refresh would. */
    backOnline() {
      offline = null;
      consentReadFails = false;
      const now = session();
      waiting.splice(0).forEach((resolve) => resolve(now ? { status: 'session', session: now } : { status: 'none' }));
      emit('refreshed');
    },
    /** Reading the consent version fails as if offline. */
    consentReadFails(fails = true) {
      consentReadFails = fails;
    },
  };
}

/** Apple and Google sheets that answer as a test says: a token is the email to sign in as. */
export function fakeNativeSignIn(answers: {
  apple?: IdToken | 'cancelled' | 'use_web' | Error;
  google?: IdToken | 'cancelled' | Error;
} = {}): NativeSignIn {
  const answer = async <T>(value: T | Error | undefined, fallback: T) => {
    if (value instanceof Error) throw value;
    return value ?? fallback;
  };
  return {
    apple: () => answer(answers.apple, 'cancelled' as const),
    google: () => answer(answers.google, 'cancelled' as const),
  };
}

/** A token for `email`, as fakeAuth reads it. */
export const tokenFor = (email: string, name: string | null = null): IdToken => ({ token: email, rawNonce: 'raw', name });

/** Remembers the last person in memory. */
export function memoryLastUser(start: { id: string; email: string | null } | null = null): LastUserStore & {
  value(): { id: string; email: string | null } | null;
} {
  let value = start;
  return {
    get: async () => value,
    set: async (user) => {
      value = user;
    },
    clear: async () => {
      value = null;
    },
    value: () => value,
  };
}
