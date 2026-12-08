import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { deviceStorage } from '@/lib/auth/device-storage';
import type { SessionStorage } from '@/lib/auth/session-storage';
import { env } from '@/lib/env';

import type { Database } from './database.types';
import { refreshRateLimitGuard } from './refresh-guard';
import { installWebCrypto } from './web-crypto';

/** A Supabase client keeping its session in `storage`. */
export function createSupabase(storage: SessionStorage): SupabaseClient<Database> {
  installWebCrypto();
  const { supabaseUrl, supabaseKey } = env();
  return createClient<Database>(supabaseUrl, supabaseKey, {
    auth: {
      storage,
      autoRefreshToken: true,
      persistSession: true,
      // The app has no URL bar; Apple's web flow hands the code over itself (supabase-auth.ts).
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
    // Looked up on each call, so it's the fetch in place then.
    global: { fetch: refreshRateLimitGuard((input, init) => globalThis.fetch(input, init)) },
  });
}

let app: SupabaseClient<Database> | null = null;

/**
 * The app's one Supabase client, made on first use. Tokens refresh only while the app is in
 * front, as Supabase recommends for React Native; an offline refresh never signs anyone out.
 */
export function appSupabase(): SupabaseClient<Database> {
  if (app) return app;
  const client = createSupabase(deviceStorage());
  AppState.addEventListener('change', (state) => {
    if (state === 'active') client.auth.startAutoRefresh();
    else client.auth.stopAutoRefresh();
  });
  if (AppState.currentState === 'active') client.auth.startAutoRefresh();
  app = client;
  return client;
}
