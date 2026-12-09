import type { AuthState } from './auth-provider';

/** Which groups of screens a person can reach right now. */
export type Open = {
  welcome: boolean;
  onboarding: boolean;
  signIn: boolean;
  /** Only the new-password screen, after a Forgot password code. */
  newPassword: boolean;
  consent: boolean;
  app: boolean;
};

const NONE: Open = { welcome: false, onboarding: false, signIn: false, newPassword: false, consent: false, app: false };

/**
 * The sign-in gate (sign-in-required design): what's open follows only from who's signed in and
 * whether onboarding finished on this phone. Privacy and Terms are open to everyone, elsewhere.
 */
export function routesFor(auth: AuthState, finished: boolean): Open {
  switch (auth.status) {
    case 'loading':
      return NONE; // the splash stays up
    case 'guest':
      return { ...NONE, welcome: true, onboarding: true, signIn: true };
    case 'expired':
      return { ...NONE, signIn: true };
    case 'signedIn':
      if (auth.mustSetPassword) return { ...NONE, newPassword: true };
      if (auth.consent === 'needed') return { ...NONE, consent: true };
      return finished ? { ...NONE, app: true } : { ...NONE, onboarding: true };
  }
}
