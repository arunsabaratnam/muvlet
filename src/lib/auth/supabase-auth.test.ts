import { createClient } from '@supabase/supabase-js';

import { authErrorCode, createAuthClient } from './supabase-auth';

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

describe('reading the stored session', () => {
  const stored = (expiresAt: number) => ({
    access_token: 'old-access-token',
    refresh_token: 'refresh-1',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAt,
    user: { id: 'user-1', email: 'ada@example.com', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' },
  });
  const now = () => Math.floor(Date.now() / 1000);

  /** The real supabase-js over a fake network, with a session already on the phone. */
  function clientWith(fetch: typeof globalThis.fetch, session: ReturnType<typeof stored>) {
    const items = new Map([['test-auth', JSON.stringify(session)]]);
    const supabase = createClient('http://127.0.0.1:54321', 'sb_publishable_test', {
      auth: {
        storageKey: 'test-auth',
        storage: {
          getItem: async (key: string) => items.get(key) ?? null,
          setItem: async (key: string, value: string) => void items.set(key, value),
          removeItem: async (key: string) => void items.delete(key),
        },
        autoRefreshToken: false,
        persistSession: true,
        detectSessionInUrl: false,
      },
      global: { fetch },
    });
    return { auth: createAuthClient(supabase), items };
  }
  const answer = (status: number, body: object) =>
    ({ ok: status < 300, status, statusText: '', headers: { get: () => null }, json: async () => body }) as unknown as Response;

  // supabase-js warns about each failed refresh; these tests expect them.
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('a session that still has time left is read as is', async () => {
    const network = jest.fn();
    const { auth } = clientWith(network, stored(now() + 3000));
    expect(await auth.getSession()).toMatchObject({ status: 'session', session: { user: { email: 'ada@example.com' } } });
    expect(network).not.toHaveBeenCalled();
  });

  test("an expired session that can't be refreshed offline is offline, and stays stored", async () => {
    jest.useFakeTimers();
    const offline = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    const { auth, items } = clientWith(offline, stored(now() - 60));
    const reading = auth.getSession();
    await jest.advanceTimersByTimeAsync(31_000); // Supabase's own retries, about 25 seconds
    expect(await reading).toEqual({ status: 'offline' });
    expect(items.has('test-auth')).toBe(true);
  });

  test('an expired session Supabase refuses to refresh is none', async () => {
    const refused = jest.fn(async () => answer(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }));
    const { auth, items } = clientWith(refused, stored(now() - 60));
    expect(await auth.getSession()).toEqual({ status: 'none' });
    expect(items.has('test-auth')).toBe(false);
  });
});
