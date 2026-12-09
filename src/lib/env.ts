/**
 * The app's public settings, from EXPO_PUBLIC_* variables (.env.local in development, the build
 * environment otherwise). Only public values belong here: secrets never ship in the app (spec §9.8).
 * Each variable is read by its full name, because Expo can only fill in names written out in full.
 */
export function env() {
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl) throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL');
  if (!supabaseKey) throw new Error('Missing EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  return {
    supabaseUrl,
    supabaseKey,
    // Optional until Google sign-in is set up (plan Task 2).
    googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || null,
    googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || null,
  };
}
