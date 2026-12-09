// Deletes the signed-in person's account and, by cascade, everything synced (spec D13). The person
// comes from their verified token, never from the request body.
import { createClient } from 'npm:@supabase/supabase-js@2';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// The secret key: the new-style key where the platform provides it, the service role key locally.
const secretKey: string =
  JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data, error } = await admin.auth.getClaims(token);
  const personId = data?.claims?.sub;
  if (error || !personId) return reply(401, { error: 'not_signed_in' });

  // Storage objects go first once photos exist (spec Phase 4): Supabase won't delete a user who
  // still owns any.
  const { error: deleteError } = await admin.auth.admin.deleteUser(personId);
  // Already gone counts as done: a second tap, or a retry after a lost reply.
  if (deleteError && deleteError.status !== 404) return reply(500, { error: 'delete_failed' });
  return reply(200, { deleted: true });
});
