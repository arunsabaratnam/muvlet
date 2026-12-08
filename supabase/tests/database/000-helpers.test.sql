-- Test helpers, used by every later file. Created without a transaction so they last for the
-- whole run; files run in name order, so this one comes first.
create extension if not exists pgtap with schema extensions;
create schema if not exists tests;

-- A person in auth.users (which fires the sign-up trigger). Returns their id.
create or replace function tests.create_user(email text, meta jsonb default '{}') returns uuid
language sql security definer set search_path = '' as $$
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          email, meta, '{}', now(), now())
  returning id
$$;

-- Their id, by email.
create or replace function tests.uid(email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where auth.users.email = uid.email
$$;

-- Act as a signed-in person for the rest of the transaction. Run `reset role;` before switching
-- to a different role.
create or replace function tests.as_user(email text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', tests.uid(email), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end
$$;

-- Act as the sync role, on a person's behalf (as inside sync_push and sync_pull).
create or replace function tests.as_sync_writer(email text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', tests.uid(email), 'role', 'authenticated')::text, true);
  perform set_config('role', 'sync_writer', true);
end
$$;

-- Act as someone with no account.
create or replace function tests.as_anon() returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end
$$;

grant usage on schema tests to anon, authenticated, sync_writer;
-- Tests only: lets pgTAP's own functions run while a test acts as sync_writer. The app's
-- functions never use the extensions schema.
grant usage on schema extensions to sync_writer;
grant execute on all functions in schema tests to anon, authenticated, sync_writer;

select plan(1);
select ok(true, 'helpers loaded');
select * from finish();
