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

-- Changes as a phone pushes them (the shared contract in the plan). Times are canonical strings.
-- A logged meal with n foods.
create or replace function tests.entry(id text, at text, name text default 'Toast', deleted text default null,
                                       foods int default 1) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'kind', 'log_entry', 'id', id, 'updated_at', at, 'deleted_at', deleted,
    'data', jsonb_build_object('day', '2026-12-01', 'slot', 'lunch', 'time', '12:30', 'name', name,
                               'photo_uri', null, 'saved_meal_id', null, 'servings', null, 'portion', 1,
                               'created_at', '2026-12-01T09:00:00.000Z'),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', 'f' || i, 'position', i - 1, 'food_id', null, 'name', 'Food ' || i, 'grams', 100,
        'amount_label', '100 g', 'per100g', jsonb_build_object('calories', 100), 'calories', 100,
        'protein', 5, 'carbs', 10, 'fat', 2, 'fruit_veg_grams', 0, 'extra', false) order by i)
      from generate_series(1, foods) i), '[]'::jsonb))
$$;

-- A food saved from a label.
create or replace function tests.food(id text, at text) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'kind', 'custom_food', 'id', id, 'updated_at', at, 'deleted_at', null,
    'data', jsonb_build_object('name', 'Oat bar', 'serving_label', '1 bar', 'serving_grams', 40, 'calories', 150,
                               'protein', 4, 'carbs', 25, 'fat', 5, 'photo_uri', null,
                               'created_at', '2026-12-01T09:00:00.000Z'))
$$;

-- A saved meal with n ingredients.
create or replace function tests.meal(id text, at text, foods int default 1) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'kind', 'saved_meal', 'id', id, 'updated_at', at, 'deleted_at', null,
    'data', jsonb_build_object('name', 'Porridge', 'photo_uri', null, 'makes', 2,
                               'created_at', '2026-12-01T09:00:00.000Z'),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', 'f' || i, 'position', i - 1, 'food_id', null, 'name', 'Food ' || i, 'grams', 100,
        'amount_label', '100 g', 'per100g', jsonb_build_object('calories', 100), 'calories', 100,
        'protein', 5, 'carbs', 10, 'fat', 2, 'fruit_veg_grams', 0) order by i)
      from generate_series(1, foods) i), '[]'::jsonb))
$$;

-- A setting.
create or replace function tests.setting(key text, at text, value jsonb) returns jsonb
language sql immutable as $$
  select jsonb_build_object('kind', 'setting', 'id', key, 'updated_at', at, 'deleted_at', null,
                            'data', jsonb_build_object('value', value))
$$;

-- Pushes these changes as the current person.
create or replace function tests.push(variadic changes jsonb[]) returns jsonb
language plpgsql as $$
begin
  return public.sync_push(to_jsonb(changes));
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
