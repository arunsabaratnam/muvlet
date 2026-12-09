// Deletes the signed-in person's account and, by cascade, everything synced (spec D13). The person
// comes from their verified token, never from the request body.
import { createClient } from 'npm:@supabase/supabase-js@2';

// The web deletion page calls this from a browser (Google Play's deletion link). The person is
// proven by the bearer token, never a cookie, so any origin may ask.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// The secret key: the new-style key where the platform provides it, the service role key locally.
const secretKey: string =
  JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req) => {
  // A browser asks first whether it may send the request.
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { error: 'not_signed_in' });
  const { data, error } = await admin.auth.getClaims(token);
  const personId = data?.claims?.sub;
  if (error || !personId) return reply(401, { error: 'not_signed_in' });

  // Storage objects go first once photos exist (spec Phase 4): Supabase won't delete a user who
  // still owns any.
  const { error: deleteError } = await admin.auth.admin.deleteUser(personId);
  // Already gone counts as done: a second tap, or a retry after a lost reply.
  if (deleteError && deleteError.status !== 404) {
    console.error('delete-account: deleteUser failed', deleteError.status, deleteError.message);
    return reply(500, { error: 'delete_failed' });
  }
  return reply(200, { deleted: true });
});
