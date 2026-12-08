import * as WebBrowser from 'expo-web-browser';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';

import { deviceStorage } from '@/lib/auth/device-storage';
import { nativeSignIn, type IdToken, type NativeSignIn } from '@/lib/auth/native-sign-in';
import { authErrorCode, createAuthClient } from '@/lib/auth/supabase-auth';
import type { AuthClient, AuthErrorCode, AuthResult, AuthUser, CodeType, Provider, Session } from '@/lib/auth/types';
import { appSupabase } from '@/lib/supabase/client';

/** The consent wording's version (spec §13). Raise it when the policy changes materially. */
export const CONSENT_VERSION = 1;

export type AuthState =
  | { status: 'loading' }
  | { status: 'guest' }
  | { status: 'signedIn'; user: AuthUser; needsConsent: boolean }
  /** The session ended without the person signing out (revoked, or deleted on another phone). */
  | { status: 'expired'; email: string | null };

type ConsentOption = { consent?: boolean };

/** A sign-in's result, saying whether the person still has to give consent (spec §12). */
export type SignInResult = { ok: true; needsConsent: boolean } | { ok: false; error: AuthErrorCode };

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
 * Signed in, and whether consent is still needed. If the consent version can't be read (offline),
 * the person isn't held at a consent screen they couldn't save; it's checked again later.
 */
async function signedInState(client: AuthClient, session: Session) {
  type SignedIn = Extract<AuthState, { status: 'signedIn' }>;
  try {
    const version = await client.consentVersion();
    const state: SignedIn = { status: 'signedIn', user: session.user, needsConsent: (version ?? 0) < CONSENT_VERSION };
    return { state, consentKnown: true };
  } catch {
    const state: SignedIn = { status: 'signedIn', user: session.user, needsConsent: false };
    return { state, consentKnown: false };
  }
}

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
  const consentKnown = useRef(true);

  useEffect(() => {
    let live = true;

    (async () => {
      const session = await client.getSession().catch(() => null);
      let next: AuthState;
      if (session) {
        const read = await signedInState(client, session);
        consentKnown.current = read.consentKnown;
        next = read.state;
      } else {
        const remembered = await lastUser.get().catch(() => null);
        next = remembered ? { status: 'expired', email: remembered.email } : { status: 'guest' };
      }
      // An action may have finished first (a sign-in tapped during launch); it wins.
      if (live) setState((was) => (was.status === 'loading' ? next : was));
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
        } else if (session && (event === 'user_updated' || (event === 'refreshed' && !consentKnown.current))) {
          const read = await signedInState(client, session);
          consentKnown.current = read.consentKnown;
          if (live) setState((was) => (was.status === 'signedIn' ? read.state : was));
        }
      }, 0);
    });

    return () => {
      live = false;
      stop();
    };
  }, [client, lastUser]);

  /** After a sign-in that worked: record consent first if it was given, then show signed in. */
  async function afterSignIn(result: AuthResult, opts?: ConsentOption): Promise<SignInResult> {
    if (!result.ok) return result;
    const session = await client.getSession();
    if (!session) return { ok: false, error: 'unknown' };
    // If recording consent fails, the person is asked again (needsConsent), never skipped.
    if (opts?.consent) await client.recordConsent(CONSENT_VERSION);
    await lastUser.set({ id: session.user.id, email: session.user.email }).catch(() => {});
    const read = await signedInState(client, session);
    consentKnown.current = read.consentKnown;
    setState(read.state);
    return { ok: true, needsConsent: read.state.needsConsent };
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
    verifyCode: async (email, code, type, opts) => afterSignIn(await client.verifyCode(email, code, type), opts),
    signIn: async (email, password) => afterSignIn(await client.signIn(email, password)),
    setPassword: (password) => client.setPassword(password),
    async giveConsent() {
      const result = await client.recordConsent(CONSENT_VERSION);
      if (result.ok) setState((was) => (was.status === 'signedIn' ? { ...was, needsConsent: false } : was));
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
