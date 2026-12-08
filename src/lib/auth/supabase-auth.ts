/**
 * The app's AuthClient on top of supabase-js: the one place that knows Supabase Auth's API and
 * error codes. Everything else uses the AuthClient interface in types.ts.
 *
 * At runtime this imports only @supabase/supabase-js (types come from ./types), so the Node
 * integration tests can load it as it is and run it against the local stack.
 */
import type { AuthChangeEvent, Session as SupabaseSession, SupabaseClient } from '@supabase/supabase-js';

import type { AuthClient, AuthErrorCode, AuthEvent, AuthResult, Session, SessionRead } from './types';

/** Apple's web flow returns here (spec D5); the URL is allow-listed in the Supabase dashboard. */
export const AUTH_REDIRECT = 'muvlet://auth/callback';

const CODES: Record<string, AuthErrorCode> = {
  invalid_credentials: 'invalid_credentials',
  user_already_exists: 'email_taken',
  email_exists: 'email_taken',
  weak_password: 'weak_password',
  otp_expired: 'invalid_code',
  invalid_otp: 'invalid_code',
  over_email_send_rate_limit: 'rate_limited',
  over_request_rate_limit: 'rate_limited',
  over_sms_send_rate_limit: 'rate_limited',
  email_not_confirmed: 'not_confirmed',
};

/** What went wrong, as one of the app's codes. Anything unrecognised is 'unknown'. */
export function authErrorCode(error: unknown): AuthErrorCode {
  if (!error || typeof error !== 'object') return 'unknown';
  const { name, code, status } = error as { name?: string; code?: string; status?: number };
  if (name === 'AuthRetryableFetchError' || name === 'FunctionsFetchError' || error instanceof TypeError) {
    return 'network';
  }
  if (code && code in CODES) return CODES[code];
  if (status === 429) return 'rate_limited';
  return 'unknown';
}

const OK: AuthResult = { ok: true };
const failed = (error: unknown): AuthResult => ({ ok: false, error: authErrorCode(error) });
/** Runs a Supabase call and turns its error, thrown or returned, into a result. */
async function attempt(call: () => PromiseLike<{ error: unknown }>): Promise<AuthResult> {
  try {
    const { error } = await call();
    return error ? failed(error) : OK;
  } catch (error) {
    return failed(error);
  }
}

function toSession(session: SupabaseSession | null): Session | null {
  if (!session) return null;
  const meta = session.user.user_metadata ?? {};
  return {
    user: {
      id: session.user.id,
      email: session.user.email ?? null,
      name: meta.name ?? meta.full_name ?? null,
    },
  };
}

const EVENTS: Partial<Record<AuthChangeEvent, AuthEvent>> = {
  SIGNED_IN: 'signed_in',
  INITIAL_SESSION: 'signed_in',
  SIGNED_OUT: 'signed_out',
  TOKEN_REFRESHED: 'refreshed',
  USER_UPDATED: 'user_updated',
};

type OpenAuthSession = (url: string, redirect: string) => Promise<{ type: string; url?: string }>;

// The schema's generated types live with the app; this module stays independent of them.
type AnySupabase = SupabaseClient<any, any, any>;

export function createAuthClient(supabase: AnySupabase, openAuthSession?: OpenAuthSession): AuthClient {
  const userId = async () => (await supabase.auth.getSession()).data.session?.user.id ?? null;

  return {
    async getSession(): Promise<SessionRead> {
      const { data, error } = await supabase.auth.getSession();
      const session = toSession(data.session);
      if (session) return { status: 'session', session };
      // A refresh that couldn't reach Supabase leaves the session stored, to try again (spec D7).
      return error && authErrorCode(error) === 'network' ? { status: 'offline' } : { status: 'none' };
    },

    onChange(listener) {
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        const mapped = EVENTS[event];
        if (event === 'INITIAL_SESSION' && !session) return;
        if (mapped) listener(toSession(session), mapped);
      });
      return () => data.subscription.unsubscribe();
    },

    async signUp(email, password, name) {
      try {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: name ? { name } : {} },
        });
        if (error) return failed(error);
        // With confirmations on, Supabase answers an existing email with a stand-in user that has
        // no identities, rather than saying so (it doesn't reveal which emails have accounts).
        if (data.user && data.user.identities?.length === 0) return { ok: false, error: 'email_taken' };
        return OK;
      } catch (error) {
        return failed(error);
      }
    },

    sendCode(email, type) {
      return attempt(() =>
        type === 'signup' ? supabase.auth.resend({ type: 'signup', email }) : supabase.auth.resetPasswordForEmail(email),
      );
    },

    verifyCode(email, code, type) {
      return attempt(() => supabase.auth.verifyOtp({ email, token: code, type }));
    },

    signIn(email, password) {
      return attempt(() => supabase.auth.signInWithPassword({ email, password }));
    },

    async signInWithIdToken(provider, token, rawNonce, name) {
      const result = await attempt(() => supabase.auth.signInWithIdToken({ provider, token, nonce: rawNonce }));
      // Apple sends the name only the first time, so keep it if the profile has none yet.
      if (result.ok && name) {
        const id = await userId();
        if (id) {
          await supabase
            .from('profiles')
            .update({ display_name: name.slice(0, 60) })
            .eq('user_id', id)
            .is('display_name', null);
        }
      }
      return result;
    },

    async signInWithAppleWeb() {
      if (!openAuthSession) return { ok: false, error: 'unknown' };
      try {
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'apple',
          options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true },
        });
        if (error || !data.url) return failed(error);
        const result = await openAuthSession(data.url, AUTH_REDIRECT);
        if (result.type !== 'success' || !result.url) return { ok: false, error: 'cancelled' };
        const code = new URL(result.url).searchParams.get('code');
        if (!code) return { ok: false, error: 'unknown' };
        return attempt(() => supabase.auth.exchangeCodeForSession(code));
      } catch (error) {
        return failed(error);
      }
    },

    setPassword(password) {
      return attempt(() => supabase.auth.updateUser({ password }));
    },

    async consentVersion() {
      const { data, error } = await supabase.from('profiles').select('health_consent_version').maybeSingle();
      if (error) throw error;
      return (data?.health_consent_version as number | null | undefined) ?? null;
    },

    async recordConsent(version) {
      const id = await userId();
      if (!id) return { ok: false, error: 'unknown' };
      return attempt(() =>
        supabase
          .from('profiles')
          .update({ health_consent_at: new Date().toISOString(), health_consent_version: version })
          .eq('user_id', id),
      );
    },

    async signOut() {
      await supabase.auth.signOut({ scope: 'local' });
    },

    async deleteAccount() {
      try {
        const { data, error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
        if (error) return failed(error);
        if (data?.deleted !== true) return { ok: false, error: 'unknown' };
        await supabase.auth.signOut({ scope: 'local' });
        return OK;
      } catch (error) {
        return failed(error);
      }
    },
  };
}
