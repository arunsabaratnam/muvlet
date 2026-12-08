-- sync_push: a phone's changes in, a verdict for each out (spec D11, §11.2; the plan's shared
-- contract). Last write wins per record by the phone's edit time, clamped to now + 2 minutes.

-- A time in the exact form of JS Date.toISOString(): UTC, milliseconds, Z. Phones compare these
-- strings, so every time the server sends back goes through here.
create function private.iso(t timestamptz) returns text
language sql stable set search_path = '' as $$
  select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

-- One record as a phone sees it: what pull returns, and the winner a losing push gets back.
-- Null if it doesn't exist. STABLE, so inside sync_pull it reads the same snapshot as the rest.
-- Numbers reach JSON through their text form, which is rounded to 15 digits whenever a session
-- has extra_float_digits at 0; at 1 it's the shortest exact form, so a phone gets back exactly
-- the double it sent (0.30000000000000004 stays 0.30000000000000004).
create function private.record_json(uid uuid, kind text, rid text) returns jsonb
language plpgsql stable set search_path = '' set extra_float_digits = 1 as $$
declare
  r jsonb;
begin
  if kind = 'log_entry' then
    select jsonb_build_object(
      'kind', 'log_entry', 'id', e.id, 'version', e.version,
      'updated_at', private.iso(e.updated_at), 'deleted_at', private.iso(e.deleted_at),
      'data', jsonb_build_object('day', e.day, 'slot', e.slot, 'time', e.time, 'name', e.name,
                                 'photo_uri', e.photo_uri, 'saved_meal_id', e.saved_meal_id,
                                 'servings', e.servings, 'portion', e.portion,
                                 'created_at', private.iso(e.created_at)),
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', i.id, 'position', i.position, 'food_id', i.food_id, 'name', i.name, 'grams', i.grams,
                 'amount_label', i.amount_label, 'per100g', i.per100g, 'calories', i.calories,
                 'protein', i.protein, 'carbs', i.carbs, 'fat', i.fat,
                 'fruit_veg_grams', i.fruit_veg_grams, 'extra', i.extra) order by i.position, i.id)
          from public.log_item i where i.user_id = e.user_id and i.entry_id = e.id), '[]'::jsonb))
      into r
      from public.log_entry e where e.user_id = uid and e.id = rid;
  elsif kind = 'saved_meal' then
    select jsonb_build_object(
      'kind', 'saved_meal', 'id', m.id, 'version', m.version,
      'updated_at', private.iso(m.updated_at), 'deleted_at', private.iso(m.deleted_at),
      'data', jsonb_build_object('name', m.name, 'photo_uri', m.photo_uri, 'makes', m.makes,
                                 'created_at', private.iso(m.created_at)),
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', i.id, 'position', i.position, 'food_id', i.food_id, 'name', i.name, 'grams', i.grams,
                 'amount_label', i.amount_label, 'per100g', i.per100g, 'calories', i.calories,
                 'protein', i.protein, 'carbs', i.carbs, 'fat', i.fat,
                 'fruit_veg_grams', i.fruit_veg_grams) order by i.position, i.id)
          from public.saved_meal_item i where i.user_id = m.user_id and i.meal_id = m.id), '[]'::jsonb))
      into r
      from public.saved_meal m where m.user_id = uid and m.id = rid;
  elsif kind = 'custom_food' then
    select jsonb_build_object(
      'kind', 'custom_food', 'id', f.id, 'version', f.version,
      'updated_at', private.iso(f.updated_at), 'deleted_at', private.iso(f.deleted_at),
      'data', jsonb_build_object('name', f.name, 'serving_label', f.serving_label, 'serving_grams', f.serving_grams,
                                 'calories', f.calories, 'protein', f.protein, 'carbs', f.carbs, 'fat', f.fat,
                                 'photo_uri', f.photo_uri, 'created_at', private.iso(f.created_at)))
      into r
      from public.custom_food f where f.user_id = uid and f.id = rid;
  elsif kind = 'setting' then
    select jsonb_build_object(
      'kind', 'setting', 'id', s.key, 'version', s.version,
      'updated_at', private.iso(s.updated_at), 'deleted_at', null,
      'data', jsonb_build_object('value', s.value))
      into r
      from public.user_setting s where s.user_id = uid and s.key = rid;
  end if;
  return r;
end
$$;

-- Applies one change, or says why not. Runs inside its own subtransaction (the exception block),
-- so a change that fails partway leaves nothing behind and the rest of the push carries on.
-- `records` is the person's record count so far, for the quota. 'inserted' tells the caller a new
-- record was created; sync_push removes it before replying.
create function private.apply_change(uid uuid, v bigint, records int, change jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  kind text := change ->> 'kind';
  rid text := change ->> 'id';
  d jsonb := change -> 'data';
  items jsonb := coalesce(change -> 'items', '[]'::jsonb);
  at timestamptz;
  stored timestamptz;
  bad_check text;
begin
  if kind not in ('log_entry', 'saved_meal', 'custom_food', 'setting') then
    return jsonb_build_object('kind', kind, 'id', rid, 'status', 'rejected', 'reason', 'unknown_kind');
  end if;
  if kind = 'setting' and rid not in ('onboarding.answers', 'food.overrides', 'food.prefs') then
    return jsonb_build_object('kind', kind, 'id', rid, 'status', 'rejected', 'reason', 'unknown_setting');
  end if;
  if jsonb_typeof(items) <> 'array' then
    return jsonb_build_object('kind', kind, 'id', rid, 'status', 'rejected', 'reason', 'bad_value');
  end if;
  if jsonb_array_length(items) > 100 then
    return jsonb_build_object('kind', kind, 'id', rid, 'status', 'rejected', 'reason', 'too_many_items');
  end if;

  begin
    at := date_trunc('milliseconds', least((change ->> 'updated_at')::timestamptz, now() + interval '2 minutes'));
    stored := case kind
      when 'log_entry'   then (select updated_at from public.log_entry    where user_id = uid and id = rid)
      when 'saved_meal'  then (select updated_at from public.saved_meal   where user_id = uid and id = rid)
      when 'custom_food' then (select updated_at from public.custom_food  where user_id = uid and id = rid)
      when 'setting'     then (select updated_at from public.user_setting where user_id = uid and key = rid)
    end;
    if stored is not null and at < stored then
      return jsonb_build_object('kind', kind, 'id', rid, 'status', 'lost',
                                'winner', private.record_json(uid, kind, rid));
    end if;
    if stored is null and records >= 100000 then
      return jsonb_build_object('kind', kind, 'id', rid, 'status', 'rejected', 'reason', 'over_quota');
    end if;

    if kind = 'log_entry' then
      insert into public.log_entry (user_id, id, version, day, slot, time, name, photo_uri, saved_meal_id,
                                    servings, portion, created_at, updated_at, server_updated_at, deleted_at)
      values (uid, rid, v, (d ->> 'day')::date, d ->> 'slot', d ->> 'time', d ->> 'name', d ->> 'photo_uri',
              d ->> 'saved_meal_id', (d ->> 'servings')::double precision,
              coalesce((d ->> 'portion')::double precision, 1), (d ->> 'created_at')::timestamptz,
              at, now(), (change ->> 'deleted_at')::timestamptz)
      on conflict (user_id, id) do update set
        version = excluded.version, day = excluded.day, slot = excluded.slot, time = excluded.time,
        name = excluded.name, photo_uri = excluded.photo_uri, saved_meal_id = excluded.saved_meal_id,
        servings = excluded.servings, portion = excluded.portion, created_at = excluded.created_at,
        updated_at = excluded.updated_at, server_updated_at = excluded.server_updated_at,
        deleted_at = excluded.deleted_at;
      delete from public.log_item where user_id = uid and entry_id = rid;
      insert into public.log_item (user_id, entry_id, id, position, food_id, name, grams, amount_label, per100g,
                                   calories, protein, carbs, fat, fruit_veg_grams, extra)
      select uid, rid, i ->> 'id', (i ->> 'position')::int, i ->> 'food_id', i ->> 'name',
             (i ->> 'grams')::double precision, i ->> 'amount_label', nullif(i -> 'per100g', 'null'::jsonb),
             (i ->> 'calories')::double precision, (i ->> 'protein')::double precision,
             (i ->> 'carbs')::double precision, (i ->> 'fat')::double precision,
             coalesce((i ->> 'fruit_veg_grams')::double precision, 0), coalesce((i ->> 'extra')::boolean, false)
        from jsonb_array_elements(items) i;
    elsif kind = 'saved_meal' then
      insert into public.saved_meal (user_id, id, version, name, photo_uri, makes, created_at, updated_at,
                                     server_updated_at, deleted_at)
      values (uid, rid, v, d ->> 'name', d ->> 'photo_uri', (d ->> 'makes')::double precision,
              (d ->> 'created_at')::timestamptz, at, now(), (change ->> 'deleted_at')::timestamptz)
      on conflict (user_id, id) do update set
        version = excluded.version, name = excluded.name, photo_uri = excluded.photo_uri, makes = excluded.makes,
        created_at = excluded.created_at, updated_at = excluded.updated_at,
        server_updated_at = excluded.server_updated_at, deleted_at = excluded.deleted_at;
      delete from public.saved_meal_item where user_id = uid and meal_id = rid;
      insert into public.saved_meal_item (user_id, meal_id, id, position, food_id, name, grams, amount_label,
                                          per100g, calories, protein, carbs, fat, fruit_veg_grams)
      select uid, rid, i ->> 'id', (i ->> 'position')::int, i ->> 'food_id', i ->> 'name',
             (i ->> 'grams')::double precision, i ->> 'amount_label', nullif(i -> 'per100g', 'null'::jsonb),
             (i ->> 'calories')::double precision, (i ->> 'protein')::double precision,
             (i ->> 'carbs')::double precision, (i ->> 'fat')::double precision,
             coalesce((i ->> 'fruit_veg_grams')::double precision, 0)
        from jsonb_array_elements(items) i;
    elsif kind = 'custom_food' then
      insert into public.custom_food (user_id, id, version, name, serving_label, serving_grams, calories, protein,
                                      carbs, fat, photo_uri, created_at, updated_at, server_updated_at, deleted_at)
      values (uid, rid, v, d ->> 'name', d ->> 'serving_label', (d ->> 'serving_grams')::double precision,
              (d ->> 'calories')::double precision, (d ->> 'protein')::double precision,
              (d ->> 'carbs')::double precision, (d ->> 'fat')::double precision, d ->> 'photo_uri',
              (d ->> 'created_at')::timestamptz, at, now(), (change ->> 'deleted_at')::timestamptz)
      on conflict (user_id, id) do update set
        version = excluded.version, name = excluded.name, serving_label = excluded.serving_label,
        serving_grams = excluded.serving_grams, calories = excluded.calories, protein = excluded.protein,
        carbs = excluded.carbs, fat = excluded.fat, photo_uri = excluded.photo_uri,
        created_at = excluded.created_at, updated_at = excluded.updated_at,
        server_updated_at = excluded.server_updated_at, deleted_at = excluded.deleted_at;
    else
      insert into public.user_setting (user_id, key, version, value, updated_at, server_updated_at)
      values (uid, rid, v, d -> 'value', at, now())
      on conflict (user_id, key) do update set
        version = excluded.version, value = excluded.value, updated_at = excluded.updated_at,
        server_updated_at = excluded.server_updated_at;
    end if;

    return jsonb_build_object('kind', kind, 'id', rid, 'status', 'applied', 'updated_at', private.iso(at),
                              'inserted', stored is null);
  exception
    when check_violation then
      get stacked diagnostics bad_check = constraint_name;
      return jsonb_build_object('kind', kind, 'id', rid, 'status', 'rejected', 'reason', bad_check);
    when data_exception or not_null_violation or unique_violation then
      return jsonb_build_object('kind', kind, 'id', rid, 'status', 'rejected', 'reason', 'bad_value');
  end;
end
$$;

create function public.sync_push(changes jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.uid();
  state public.sync_state;
  v bigint;
  change jsonb;
  n int := 0;
  result jsonb;
  results jsonb := '[]'::jsonb;
  applied int := 0;
  added int := 0;
begin
  -- One push at a time per person: everything below happens under this row's lock.
  select * into state from public.sync_state where user_id = uid for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'no_account';
  end if;

  -- A malformed call is an app bug, not data: refuse all of it.
  if jsonb_typeof(changes) is distinct from 'array' then
    raise exception using errcode = 'PT400', message = 'sync_push: changes must be an array';
  end if;
  if jsonb_array_length(changes) > 200 then
    raise exception using errcode = 'PT400', message = 'sync_push: at most 200 changes';
  end if;
  for change in select value from jsonb_array_elements(changes) loop
    n := n + 1;
    if jsonb_typeof(change) is distinct from 'object'
       or jsonb_typeof(change -> 'kind') is distinct from 'string'
       or jsonb_typeof(change -> 'id') is distinct from 'string'
       or jsonb_typeof(change -> 'updated_at') is distinct from 'string'
       or jsonb_typeof(change -> 'data') is distinct from 'object' then
      raise exception using errcode = 'PT400', message = format('sync_push: change %s is malformed', n);
    end if;
  end loop;

  v := state.version + 1;
  for change in select value from jsonb_array_elements(changes) loop
    result := private.apply_change(uid, v, state.record_count + added, change);
    if result ->> 'status' = 'applied' then
      applied := applied + 1;
      if (result ->> 'inserted')::boolean then
        added := added + 1;
      end if;
      result := result - 'inserted';
    end if;
    results := results || jsonb_build_array(result);
  end loop;

  if applied > 0 then
    update public.sync_state set version = v, record_count = record_count + added where user_id = uid;
    state.version := v;
  end if;
  return jsonb_build_object('version', state.version, 'results', results);
end
$$;

-- The helpers run with the caller's rights (sync_writer's, inside sync_push), so RLS applies.
revoke execute on function private.iso(timestamptz), private.record_json(uuid, text, text),
                           private.apply_change(uuid, bigint, int, jsonb) from public, anon, authenticated;
grant execute on function private.iso(timestamptz), private.record_json(uuid, text, text),
                          private.apply_change(uuid, bigint, int, jsonb) to sync_writer;

-- sync_push runs as sync_writer: phones can't write tables any other way (spec §9.1).
grant create on schema public to sync_writer;
alter function public.sync_push(jsonb) owner to sync_writer;
revoke create on schema public from sync_writer;
revoke execute on function public.sync_push(jsonb) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
