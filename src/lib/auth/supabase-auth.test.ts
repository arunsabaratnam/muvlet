import { authErrorCode } from './supabase-auth';

const withCode = (code: string, status = 400) => Object.assign(new Error(code), { code, status });

test.each([
  ['invalid_credentials', 'invalid_credentials'],
  ['user_already_exists', 'email_taken'],
  ['email_exists', 'email_taken'],
  ['weak_password', 'weak_password'],
  ['otp_expired', 'invalid_code'],
  ['invalid_otp', 'invalid_code'],
  ['over_email_send_rate_limit', 'rate_limited'],
  ['over_request_rate_limit', 'rate_limited'],
  ['over_sms_send_rate_limit', 'rate_limited'],
  ['email_not_confirmed', 'not_confirmed'],
  ['something_new', 'unknown'],
])('Supabase code %s is %s', (code, expected) => {
  expect(authErrorCode(withCode(code))).toBe(expected);
});

test('a fetch that never reached Supabase is network', () => {
  expect(authErrorCode(Object.assign(new Error('Failed to fetch'), { name: 'AuthRetryableFetchError' }))).toBe('network');
  expect(authErrorCode(Object.assign(new Error('Failed'), { name: 'FunctionsFetchError' }))).toBe('network');
  expect(authErrorCode(new TypeError('Network request failed'))).toBe('network');
});

test('a 429 with no code is rate_limited', () => {
  expect(authErrorCode(Object.assign(new Error('Too many'), { status: 429 }))).toBe('rate_limited');
});

test('nothing at all is unknown', () => {
  expect(authErrorCode(undefined)).toBe('unknown');
});
