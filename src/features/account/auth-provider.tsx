import * as WebBrowser from 'expo-web-browser';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';

import { deviceStorage } from '@/lib/auth/device-storage';
import { nativeSignIn, type IdToken, type NativeSignIn } from '@/lib/auth/native-sign-in';
import { authErrorCode, createAuthClient } from '@/lib/auth/supabase-auth';
import type { AuthClient, AuthErrorCode, AuthResult, AuthUser, CodeType, Provider, Session, SessionRead } from '@/lib/auth/types';
import { appSupabase } from '@/lib/supabase/client';

/** The consent wording's version (spec §13). Raise it when the policy changes materially. */
export const CONSENT_VERSION = 1;

/**
 * Whether the person has agreed to back up their health details at the current version: given,
 * needed (never, or an older version), or unknown (it couldn't be read, offline). Unknown blocks
 * nothing; it's checked again when the session refreshes.
 */
export type Consent = 'given' | 'needed' | 'unknown';

export type AuthState =
  | { status: 'loading' }
  | { status: 'guest' }
  /** mustSetPassword: signed in by a Forgot password code, and the new password isn't saved yet. */
  | { status: 'signedIn'; user: AuthUser; consent: Consent; mustSetPassword: boolean }
  /** The session ended without the person signing out (revoked, or deleted on another phone). */
  | { status: 'expired'; email: string | null };

type ConsentOption = { consent?: boolean };

/** A sign-in's result, saying where consent stands (spec §12). */
export type SignInResult = { ok: true; consent: Consent } | { ok: false; error: AuthErrorCode };

/** Whether this phone may back up to the account: signed in, with consent given at this version. */
export function maySync(state: AuthState): boolean {
  return state.status === 'signedIn' && state.consent === 'given';
}

export type Auth = AuthState & {
  signInWithApple(opts?: ConsentOption): Promise<SignInResult>;
  signInWithGoogle(opts?: ConsentOption): Promise<SignInResult>;
  signUp(email: string, password: string, name: string | null): Promise<AuthResult>;
  sendCode(email: string, type: CodeType): Promise<AuthResult>;
  verifyCode(email: string, code: string, type: CodeType, opts?: ConsentOption): Promise<SignInResult>;
  signIn(email: string, password: string): Promise<SignInResult>;
  setPassword(password: string): Promise<AuthResult>;
  giveConsent(): Promise<AuthResult>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<AuthResult>;
};

/** Who was last signed in on this phone, so a session that ends by itself reads as "expired". */
export type LastUserStore = {
  get(): Promise<{ id: string; email: string | null } | null>;
  set(user: { id: string; email: string | null }): Promise<void>;
  clear(): Promise<void>;
};

const LAST_USER_KEY = 'muvlet.last-user';

/** Kept in the same encrypted, device-only storage as the session (an email is personal). */
function deviceLastUser(): LastUserStore {
  return {
    async get() {
      const saved = await deviceStorage().getItem(LAST_USER_KEY);
      return saved ? JSON.parse(saved) : null;
    },
    set: (user) => deviceStorage().setItem(LAST_USER_KEY, JSON.stringify(user)),
    clear: () => deviceStorage().removeItem(LAST_USER_KEY),
  };
}

function appClient(): AuthClient {
  return createAuthClient(appSupabase(), (url, redirect) => WebBrowser.openAuthSessionAsync(url, redirect));
}

const OK: AuthResult = { ok: true };
const CANCELLED: SignInResult = { ok: false, error: 'cancelled' };

/**
 * Signed in, and where consent stands. If the consent version can't be read (offline), it's
 * unknown: the person isn't held at a consent screen they couldn't save; it's checked again later.
 */
async function signedInState(client: AuthClient, session: Session, mustSetPassword = false) {
  type SignedIn = Extract<AuthState, { status: 'signedIn' }>;
  let consent: Consent;
  try {
    consent = ((await client.consentVersion()) ?? 0) < CONSENT_VERSION ? 'needed' : 'given';
  } catch {
    consent = 'unknown';
  }
  const state: SignedIn = { status: 'signedIn', user: session.user, consent, mustSetPassword };
  return state;
}

/**
 * How long launch waits on Supabase before trusting who's remembered on this phone. Offline, its
 * refresh retries run for about 25 seconds; nobody should wait on a loading screen for that.
 */
const LAUNCH_WAIT_MS = 1500;

type Remembered = { id: string; email: string | null };

/** Signed in as the person remembered here, before Supabase can confirm it; consent not yet known. */
const rememberedState = (user: Remembered): AuthState => ({
  status: 'signedIn',
  user: { id: user.id, email: user.email, name: null },
  consent: 'unknown',
  mustSetPassword: false,
});

const Context = createContext<Auth | null>(null);

/**
 * Who's signed in, and every account action, for the whole app (spec D5–D7, §12). Offline never
 * signs anyone out: only Supabase ending the session does, and that leaves the phone's data alone.
 */
export function AuthProvider({
  client: givenClient,
  native: givenNative,
  lastUser: givenLastUser,
  children,
}: {
  client?: AuthClient;
  native?: NativeSignIn;
  lastUser?: LastUserStore;
  children: ReactNode;
}) {
  // Made once; tests pass stand-ins, the app uses the real ones.
  const [{ client, native, lastUser }] = useState(() => ({
    client: givenClient ?? appClient(),
    native: givenNative ?? nativeSignIn,
    lastUser: givenLastUser ?? deviceLastUser(),
  }));
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  // Set while signOut() or deleteAccount() runs, so their own "signed out" isn't read as expired.
  const signingOut = useRef(false);
  // The state now, for the change listener, which outlives any one render.
  const current = useRef(state);
  useEffect(() => {
    current.current = state;
  }, [state]);

  useEffect(() => {
    let live = true;

    (async () => {
      // A session that can't be read (the Keychain locked, say) isn't proof of being signed out.
      const reading = client.getSession().catch((): SessionRead => ({ status: 'offline' }));
      const remembered = await lastUser.get().catch(() => null);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const quick = await Promise.race([
        reading,
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), LAUNCH_WAIT_MS);
        }),
      ]);
      clearTimeout(timer);

      // Offline, or Supabase still retrying: the remembered person stays signed in, consent
      // unknown, until the session refreshes. With no one remembered, it reads as expired till then.
      const offline = (): AuthState =>
        remembered ? rememberedState(remembered) : { status: 'expired', email: null };
      // An action may have finished first (a sign-in tapped during launch); it wins.
      let provisional: AuthState | null = null;
      if (!quick || quick.status === 'offline') {
        const shown = offline();
        provisional = shown;
        if (live) setState((was) => (was.status === 'loading' ? shown : was));
      }

      const read = quick ?? (await reading);
      let next: AuthState;
      if (read.status === 'session') {
        next = await signedInState(client, read.session);
      } else if (read.status === 'none') {
        next = remembered ? { status: 'expired', email: remembered.email } : { status: 'guest' };
      } else {
        next = provisional ?? offline();
      }
      if (live) setState((was) => (was.status === 'loading' || was === provisional ? next : was));
    })();

    const stop = client.onChange((session, event) => {
      // supabase-js calls this inside its own lock, and calling back into it from here would wait
      // on that lock forever, so the work runs a tick later. Sign-ins set their own state.
      setTimeout(async () => {
        if (!live) return;
        if (event === 'signed_out') {
          if (signingOut.current) return;
          const remembered = await lastUser.get().catch(() => null);
          if (live) setState({ status: 'expired', email: remembered?.email ?? null });
        } else if (session && (event === 'user_updated' || event === 'refreshed')) {
          // A refresh confirms a session that couldn't be checked at launch (offline), and reads
          // consent if that's still unknown; otherwise there's nothing new to read.
          const now = current.current;
          if (event === 'refreshed' && now.status === 'signedIn' && now.consent !== 'unknown') return;
          const read = await signedInState(client, session);
          const back = (was: AuthState) => was.status === 'signedIn' || was.status === 'expired' || was.status === 'loading';
          // A refresh doesn't end a password reset that's still waiting for the new password.
          const keep = (was: AuthState) => was.status === 'signedIn' && was.mustSetPassword;
          if (live) setState((was) => (back(was) ? { ...read, mustSetPassword: keep(was) } : was));
        }
      }, 0);
    });

    return () => {
      live = false;
      stop();
    };
  }, [client, lastUser]);

  /** After a sign-in that worked: record consent first if it was given, then show signed in. */
  async function afterSignIn(
    result: AuthResult,
    opts?: ConsentOption & { mustSetPassword?: boolean },
  ): Promise<SignInResult> {
    if (!result.ok) return result;
    const stored = await client.getSession();
    if (stored.status !== 'session') return { ok: false, error: stored.status === 'offline' ? 'network' : 'unknown' };
    const { session } = stored;
    // If recording consent fails, the person is asked again (consent needed), never skipped.
    if (opts?.consent) await client.recordConsent(CONSENT_VERSION);
    await lastUser.set({ id: session.user.id, email: session.user.email }).catch(() => {});
    const signedIn = await signedInState(client, session, opts?.mustSetPassword ?? false);
    setState(signedIn);
    return { ok: true, consent: signedIn.consent };
  }

  async function withProvider(
    provider: Provider,
    ask: () => Promise<IdToken | 'cancelled' | 'use_web'>,
    opts?: ConsentOption,
  ): Promise<SignInResult> {
    let answer: IdToken | 'cancelled' | 'use_web';
    try {
      answer = await ask();
    } catch (error) {
      return { ok: false, error: authErrorCode(error) };
    }
    if (answer === 'cancelled') return CANCELLED;
    if (answer === 'use_web') return afterSignIn(await client.signInWithAppleWeb(), opts);
    return afterSignIn(await client.signInWithIdToken(provider, answer.token, answer.rawNonce, answer.name), opts);
  }

  /** Ends with a guest; the "signed out" event this causes is expected, not an expiry. */
  async function leave(action: () => Promise<AuthResult>): Promise<AuthResult> {
    signingOut.current = true;
    let result: AuthResult;
    try {
      result = await action();
    } catch (error) {
      result = { ok: false, error: authErrorCode(error) };
    }
    if (result.ok) {
      await lastUser.clear().catch(() => {});
      setState({ status: 'guest' });
    }
    // Let the event this caused (queued a tick ago) see the flag before it's cleared.
    setTimeout(() => {
      signingOut.current = false;
    }, 0);
    return result;
  }

  const auth: Auth = {
    ...state,
    signInWithApple: (opts) => withProvider('apple', () => native.apple(), opts),
    signInWithGoogle: (opts) => withProvider('google', () => native.google(), opts),
    signUp: (email, password, name) => client.signUp(email, password, name),
    sendCode: (email, type) => client.sendCode(email, type),
    verifyCode: async (email, code, type, opts) =>
      afterSignIn(await client.verifyCode(email, code, type), { ...opts, mustSetPassword: type === 'recovery' }),
    signIn: async (email, password) => afterSignIn(await client.signIn(email, password)),
    async setPassword(password) {
      const result = await client.setPassword(password);
      if (result.ok) setState((was) => (was.status === 'signedIn' ? { ...was, mustSetPassword: false } : was));
      return result;
    },
    async giveConsent() {
      const result = await client.recordConsent(CONSENT_VERSION);
      if (result.ok) setState((was) => (was.status === 'signedIn' ? { ...was, consent: 'given' } : was));
      return result;
    },
    async signOut() {
      await leave(async () => {
        await client.signOut();
        return OK;
      });
    },
    deleteAccount: () => leave(() => client.deleteAccount()),
  };

  return <Context value={auth}>{children}</Context>;
}

export function useAuth(): Auth {
  const auth = use(Context);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}
