import type { AuthErrorCode } from '@/lib/auth/types';

/** One plain sentence for each way an account action can fail. Cancelling says nothing. */
export const ERROR_TEXT: Record<AuthErrorCode, string> = {
  network: "You're offline. Connect and try again.",
  invalid_credentials: "That email and password don't match.",
  email_taken: 'That email already has an account. Sign in instead.',
  weak_password: 'Use 8 or more characters.',
  invalid_code: "That code didn't work. Check it, or send a new one.",
  rate_limited: 'Too many tries. Wait a minute and try again.',
  not_confirmed: 'Check your email for the code first.',
  cancelled: '',
  unknown: 'Something went wrong. Try again.',
};
