import { env } from './env';

const KEYS = [
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
  'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID',
] as const;
const saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

function setEnv(values: Partial<Record<(typeof KEYS)[number], string>>) {
  for (const key of KEYS) delete process.env[key];
  Object.assign(process.env, values);
}

test('reads the four public values', () => {
  setEnv({
    EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: 'web.apps.googleusercontent.com',
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: 'ios.apps.googleusercontent.com',
  });
  expect(env()).toEqual({
    supabaseUrl: 'https://abc.supabase.co',
    supabaseKey: 'sb_publishable_x',
    googleWebClientId: 'web.apps.googleusercontent.com',
    googleIosClientId: 'ios.apps.googleusercontent.com',
  });
});

test('a missing Supabase URL says which', () => {
  setEnv({ EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' });
  expect(() => env()).toThrow('Missing EXPO_PUBLIC_SUPABASE_URL');
});

test('a missing Supabase key says which', () => {
  setEnv({ EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co' });
  expect(() => env()).toThrow('Missing EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
});

test('Google IDs are optional', () => {
  setEnv({ EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' });
  expect(env()).toMatchObject({ googleWebClientId: null, googleIosClientId: null });
});
