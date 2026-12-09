-- The tables the phone syncs, mirroring its own (src/lib/db/migrate.ts), keyed by person
-- (spec D10, §10). Every parent carries:
--   version           the person's sync counter when it was last written (the pull cursor)
--   updated_at        when it was edited on the phone, clamped (decides who wins)
--   server_updated_at the server's clock at that write (decides when a deletion is purged)
-- Caps are column checks, so Postgres names them <table>_<column>_check. sync_push sends that
-- name back as the reason a record was refused.

create table public.log_entry (
  user_id           uuid not null references auth.users on delete cascade,
  id                text not null check (char_length(id) <= 64),
  version           bigint not null,
  day               date not null,
  slot              text not null check (char_length(slot) <= 20),
  time              text not null check (char_length(time) <= 8),
  name              text not null check (char_length(name) <= 120),
  photo_uri         text check (char_length(photo_uri) <= 300),
  saved_meal_id     text check (char_length(saved_meal_id) <= 64),
  servings          double precision check (servings > 0 and servings <= 1000),
  portion           double precision not null default 1 check (portion > 0 and portion <= 1000),
  created_at        timestamptz not null,
  updated_at        timestamptz not null,
  server_updated_at timestamptz not null default now(),
  deleted_at        timestamptz,
  primary key (user_id, id)
);

create table public.log_item (
  user_id         uuid not null,
  entry_id        text not null,
  id              text not null check (char_length(id) <= 64),
  position        int not null check (position between 0 and 99),
  food_id         text check (char_length(food_id) <= 64),
  name            text not null check (char_length(name) <= 120),
  grams           double precision check (grams >= 0 and grams <= 100000),
  amount_label    text check (char_length(amount_label) <= 60),
  per100g         jsonb check (pg_column_size(per100g) <= 2048),
  calories        double precision not null check (calories >= 0 and calories < 100000),
  protein         double precision not null check (protein >= 0 and protein < 10000),
  carbs           double precision not null check (carbs >= 0 and carbs < 10000),
  fat             double precision not null check (fat >= 0 and fat < 10000),
  fruit_veg_grams double precision not null default 0 check (fruit_veg_grams >= 0 and fruit_veg_grams <= 100000),
  extra           boolean not null default false,
  primary key (user_id, entry_id, id),
  foreign key (user_id, entry_id) references public.log_entry (user_id, id) on delete cascade
);

create table public.custom_food (
  user_id           uuid not null references auth.users on delete cascade,
  id                text not null check (char_length(id) <= 64),
  version           bigint not null,
  name              text not null check (char_length(name) <= 120),
  serving_label     text not null check (char_length(serving_label) <= 60),
  serving_grams     double precision check (serving_grams >= 0 and serving_grams <= 100000),
  calories          double precision not null check (calories >= 0 and calories < 100000),
  protein           double precision not null check (protein >= 0 and protein < 10000),
  carbs             double precision not null check (carbs >= 0 and carbs < 10000),
  fat               double precision not null check (fat >= 0 and fat < 10000),
  photo_uri         text check (char_length(photo_uri) <= 300),
  created_at        timestamptz not null,
  updated_at        timestamptz not null,
  server_updated_at timestamptz not null default now(),
  deleted_at        timestamptz,
  primary key (user_id, id)
);

create table public.saved_meal (
  user_id           uuid not null references auth.users on delete cascade,
  id                text not null check (char_length(id) <= 64),
  version           bigint not null,
  name              text not null check (char_length(name) <= 120),
  photo_uri         text check (char_length(photo_uri) <= 300),
  makes             double precision not null check (makes > 0 and makes <= 1000),
  created_at        timestamptz not null,
  updated_at        timestamptz not null,
  server_updated_at timestamptz not null default now(),
  deleted_at        timestamptz,
  primary key (user_id, id)
);

create table public.saved_meal_item (
  user_id         uuid not null,
  meal_id         text not null,
  id              text not null check (char_length(id) <= 64),
  position        int not null check (position between 0 and 99),
  food_id         text check (char_length(food_id) <= 64),
  name            text not null check (char_length(name) <= 120),
  grams           double precision check (grams >= 0 and grams <= 100000),
  amount_label    text check (char_length(amount_label) <= 60),
  per100g         jsonb check (pg_column_size(per100g) <= 2048),
  calories        double precision not null check (calories >= 0 and calories < 100000),
  protein         double precision not null check (protein >= 0 and protein < 10000),
  carbs           double precision not null check (carbs >= 0 and carbs < 10000),
  fat             double precision not null check (fat >= 0 and fat < 10000),
  fruit_veg_grams double precision not null default 0 check (fruit_veg_grams >= 0 and fruit_veg_grams <= 100000),
  primary key (user_id, meal_id, id),
  foreign key (user_id, meal_id) references public.saved_meal (user_id, id) on delete cascade
);

-- Settings are never deleted, so they have no deleted_at. Only these keys sync.
create table public.user_setting (
  user_id           uuid not null references auth.users on delete cascade,
  key               text not null check (key in ('onboarding.answers', 'food.overrides', 'food.prefs')),
  version           bigint not null,
  value             jsonb not null check (pg_column_size(value) <= 16384),
  updated_at        timestamptz not null,
  server_updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- A pull is one index range scan per table; the purge finds old deletions without a full scan.
create index log_entry_pull    on public.log_entry (user_id, version, id);
create index custom_food_pull  on public.custom_food (user_id, version, id);
create index saved_meal_pull   on public.saved_meal (user_id, version, id);
create index user_setting_pull on public.user_setting (user_id, version, key);
create index log_entry_purge   on public.log_entry (server_updated_at) where deleted_at is not null;
create index custom_food_purge on public.custom_food (server_updated_at) where deleted_at is not null;
create index saved_meal_purge  on public.saved_meal (server_updated_at) where deleted_at is not null;

-- Phones reach these tables only through sync_push and sync_pull (spec §9.1), which run as
-- sync_writer and still only see the caller's rows.
alter table public.log_entry       enable row level security;
alter table public.log_item        enable row level security;
alter table public.custom_food     enable row level security;
alter table public.saved_meal      enable row level security;
alter table public.saved_meal_item enable row level security;
alter table public.user_setting    enable row level security;

revoke all on public.log_entry, public.log_item, public.custom_food, public.saved_meal,
              public.saved_meal_item, public.user_setting from anon, authenticated;
grant select, insert, update, delete on public.log_entry, public.log_item, public.custom_food,
              public.saved_meal, public.saved_meal_item, public.user_setting to sync_writer;

create policy own_rows on public.log_entry to sync_writer
  using (user_id = (select private.uid())) with check (user_id = (select private.uid()));
create policy own_rows on public.log_item to sync_writer
  using (user_id = (select private.uid())) with check (user_id = (select private.uid()));
create policy own_rows on public.custom_food to sync_writer
  using (user_id = (select private.uid())) with check (user_id = (select private.uid()));
create policy own_rows on public.saved_meal to sync_writer
  using (user_id = (select private.uid())) with check (user_id = (select private.uid()));
create policy own_rows on public.saved_meal_item to sync_writer
  using (user_id = (select private.uid())) with check (user_id = (select private.uid()));
create policy own_rows on public.user_setting to sync_writer
  using (user_id = (select private.uid())) with check (user_id = (select private.uid()));
