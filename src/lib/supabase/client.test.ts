import { createHash } from 'node:crypto';

import type { SessionStorage } from '@/lib/auth/session-storage';

import { createSupabase } from './client';

/*
 * Hermes, the phone's JavaScript engine, has no Web Crypto. Without it supabase-js sends a "plain"
 * PKCE challenge (the verifier itself) and makes the verifier with Math.random. These tests take
 * Web Crypto away the same way and check the app's client still does PKCE properly (RFC 7636).
 */

const ENV = { EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' };
const savedEnv = Object.fromEntries(Object.keys(ENV).map((key) => [key, process.env[key]]));
let savedCrypto: PropertyDescriptor | undefined;

beforeEach(() => {
  Object.assign(process.env, ENV);
  savedCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true, writable: true });
});

afterEach(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (savedCrypto) Object.defineProperty(globalThis, 'crypto', savedCrypto);
  else delete (globalThis as { crypto?: unknown }).crypto;
});

function memoryStorage(): SessionStorage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => {
      items.set(key, value);
    },
    removeItem: async (key) => {
      items.delete(key);
    },
  };
}

async function startAppleWebSignIn(storage: SessionStorage) {
  const { data, error } = await createSupabase(storage).auth.signInWithOAuth({
    provider: 'apple',
    options: { skipBrowserRedirect: true },
  });
  expect(error).toBeNull();
  return data.url ?? '';
}

test('asks for an S256 PKCE challenge on a runtime without Web Crypto', async () => {
  const storage = memoryStorage();
  const url = await startAppleWebSignIn(storage);
  expect(url).toMatch(/[?&]code_challenge_method=s256(&|$)/);
  // The challenge is base64url(SHA-256(verifier)), which is what the server checks.
  const key = [...storage.items.keys()].find((name) => name.endsWith('-code-verifier'));
  const verifier: string = JSON.parse(storage.items.get(key ?? '') ?? '""');
  const expected = createHash('sha256').update(verifier).digest('base64url');
  expect(url).toContain(`code_challenge=${expected}&`);
});

test('makes the PKCE verifier from secure random bytes on a runtime without Web Crypto', async () => {
  const storage = memoryStorage();
  await startAppleWebSignIn(storage);
  const key = [...storage.items.keys()].find((name) => name.endsWith('-code-verifier'));
  // Web Crypto's random bytes give 112 hex characters; the Math.random fallback gives 56 others.
  expect(JSON.parse(storage.items.get(key ?? '') ?? 'null')).toMatch(/^[0-9a-f]{112}$/);
});

describe('a rate-limited token refresh', () => {
  const STORAGE_KEY = 'sb-127-auth-token';
  const savedFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = savedFetch;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('keeps the session instead of signing the person out', async () => {
    jest.useFakeTimers();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const network = jest.fn(async (_input: Parameters<typeof fetch>[0], _init?: RequestInit) => ({ ok: false, status: 429, statusText: '', headers: { get: () => null }, json: async () => ({ error_code: 'over_request_rate_limit', msg: 'Too many requests' }) }) as unknown as Response);
    globalThis.fetch = network as unknown as typeof fetch;
    const storage = memoryStorage();
    const expired = Math.floor(Date.now() / 1000) - 60;
    storage.items.set(STORAGE_KEY, JSON.stringify({
      access_token: 'old-access-token', refresh_token: 'refresh-1', token_type: 'bearer', expires_in: 3600, expires_at: expired,
      user: { id: 'user-1', email: 'ada@example.com', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' },
    }));
    const reading = createSupabase(storage).auth.getSession();
    await jest.advanceTimersByTimeAsync(31_000);
    const { data, error } = await reading;
    expect(data.session).toBeNull();
    expect(error?.name).toBe('AuthRetryableFetchError');
    expect(storage.items.has(STORAGE_KEY)).toBe(true);
    // Supabase's retries waited on the phone instead of asking again.
    expect(network.mock.calls.filter(([url]) => String(url).includes('grant_type=refresh_token'))).toHaveLength(1);
  });
});
