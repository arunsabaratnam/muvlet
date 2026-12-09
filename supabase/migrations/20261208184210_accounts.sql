-- Accounts: the role that does every sync read and write, each person's profile, and their sync
-- counter (spec §9, §10).

-- sync_writer owns the sync functions. It has no BYPASSRLS, so row-level security still applies
-- inside them. Roles belong to the whole cluster, so create it only if it isn't there yet.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'sync_writer') then
    create role sync_writer nologin;
  end if;
end
$$;
grant sync_writer to postgres; -- so migrations can hand it functions
grant usage on schema public to sync_writer;

-- Helpers live here, out of the API and out of reach of anon and authenticated.
create schema private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to sync_writer;

-- The caller's id, read exactly as auth.uid() reads it. postgres can't grant sync_writer usage
-- on schema auth, so sync_writer's policies and functions use this instead (spec §19).
create function private.uid() returns uuid
language sql stable set search_path = '' as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
revoke execute on function private.uid() from public, anon, authenticated;
grant execute on function private.uid() to sync_writer;

-- What isn't a phone table: a display name and consent records.
create table public.profiles (
  user_id                uuid primary key references auth.users on delete cascade,
  display_name           text check (char_length(display_name) <= 60),
  health_consent_at      timestamptz,
  health_consent_version int,
  ai_consent_at          timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

-- Each person's change counter. Its row lock serializes their pushes.
create table public.sync_state (
  user_id      uuid primary key references auth.users on delete cascade,
  version      bigint not null default 0,
  min_cursor   bigint not null default 0, -- deletions at or below this have been purged
  record_count int    not null default 0  -- the per-person quota
);

alter table public.profiles enable row level security;
alter table public.sync_state enable row level security;
revoke all on public.profiles, public.sync_state from anon, authenticated;

-- A person reads their own profile and changes only these columns of it.
grant select on public.profiles to authenticated;
grant update (display_name, health_consent_at, health_consent_version, ai_consent_at) on public.profiles to authenticated;
create policy profiles_select_own on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Only the sync functions touch the counter.
grant select, insert, update on public.sync_state to sync_writer;
create policy own_rows on public.sync_state to sync_writer
  using (user_id = (select private.uid())) with check (user_id = (select private.uid()));

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end
$$;
create trigger profiles_touch_updated_at before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Every new account gets its profile and counter in the same transaction. The name is trimmed and
-- capped, never checked, so no name can make a sign-up fail.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, display_name)
  values (new.id, left(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name')), ''), 60));
  insert into public.sync_state (user_id) values (new.id);
  return new;
end
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();
