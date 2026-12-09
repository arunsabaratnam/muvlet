/**
 * What the app knows about accounts, independent of Supabase. Screens and the auth provider use
 * these; supabase-auth.ts is the only place that talks to Supabase Auth.
 */

export type AuthUser = { id: string; email: string | null; name: string | null };
export type Session = { user: AuthUser };
/**
 * The session stored on this phone: there, not there, or there but not refreshable right now
 * because Supabase couldn't be reached (offline, or a server error). Offline never means signed out.
 */
export type SessionRead = { status: 'session'; session: Session } | { status: 'none' } | { status: 'offline' };

/** Every way an account action can fail, as something the app can say in a sentence. */
export type AuthErrorCode =
  | 'network'
  | 'invalid_credentials'
  | 'email_taken'
  | 'weak_password'
  | 'invalid_code'
  | 'rate_limited'
  | 'not_confirmed'
  | 'cancelled'
  | 'unknown';

export type AuthResult = { ok: true } | { ok: false; error: AuthErrorCode };
export type AuthEvent = 'signed_in' | 'signed_out' | 'refreshed' | 'user_updated';
export type CodeType = 'signup' | 'recovery';
export type Provider = 'apple' | 'google';

/** Everything the app asks of Supabase Auth. The real one is supabase-auth.ts; tests use fake-auth.ts. */
export interface AuthClient {
  getSession(): Promise<SessionRead>;
  onChange(listener: (session: Session | null, event: AuthEvent) => void): () => void;
  signUp(email: string, password: string, name: string | null): Promise<AuthResult>;
  sendCode(email: string, type: CodeType): Promise<AuthResult>;
  verifyCode(email: string, code: string, type: CodeType): Promise<AuthResult>;
  signIn(email: string, password: string): Promise<AuthResult>;
  signInWithIdToken(provider: Provider, token: string, rawNonce: string, name: string | null): Promise<AuthResult>;
  /** Android: Apple's web flow in an in-app browser (spec D5). */
  signInWithAppleWeb(): Promise<AuthResult>;
  setPassword(password: string): Promise<AuthResult>;
  /** The consent version on the person's profile, or null. Throws if it can't be read. */
  consentVersion(): Promise<number | null>;
  recordConsent(version: number): Promise<AuthResult>;
  /** Signs out this phone only; other phones stay signed in. */
  signOut(): Promise<void>;
  deleteAccount(): Promise<AuthResult>;
}
