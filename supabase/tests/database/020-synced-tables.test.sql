begin;
select plan(35);

-- privileges: phones reach these tables only through the sync functions
select table_privs_are('public', t, 'authenticated', array[]::text[], t || ': authenticated has nothing')
  from unnest(array['log_entry','log_item','custom_food','saved_meal','saved_meal_item','user_setting']) t;
select table_privs_are('public', t, 'anon', array[]::text[], t || ': anon has nothing')
  from unnest(array['log_entry','log_item','custom_food','saved_meal','saved_meal_item','user_setting']) t;
select table_privs_are('public', t, 'sync_writer', array['DELETE','INSERT','SELECT','UPDATE'], t || ': sync_writer reads and writes')
  from unnest(array['log_entry','log_item','custom_food','saved_meal','saved_meal_item','user_setting']) t;

select ok(bool_and(relrowsecurity), 'RLS is on for every synced table') from pg_class
 where oid in ('public.log_entry'::regclass, 'public.log_item'::regclass, 'public.custom_food'::regclass,
               'public.saved_meal'::regclass, 'public.saved_meal_item'::regclass, 'public.user_setting'::regclass);
select is((select count(*) from information_schema.columns where table_schema = 'public' and data_type = 'real'),
          0::bigint, 'no 4-byte floats anywhere');
select col_type_is('public', 'log_item', 'calories', 'double precision', 'nutrients are 8-byte');

-- sync_writer sees and writes only its caller's rows
select tests.create_user('a@test.dev');
select tests.create_user('b@test.dev');
insert into public.log_entry (user_id, id, version, day, slot, time, name, created_at, updated_at)
values (tests.uid('a@test.dev'), 'e1', 1, '2026-12-01', 'lunch', '12:30', 'A', now(), now()),
       (tests.uid('b@test.dev'), 'e1', 1, '2026-12-01', 'lunch', '12:30', 'B', now(), now());
insert into public.log_item (user_id, entry_id, id, position, name, calories, protein, carbs, fat)
values (tests.uid('a@test.dev'), 'e1', 'f1', 0, 'F', 1, 1, 1, 1), (tests.uid('b@test.dev'), 'e1', 'f1', 0, 'F', 1, 1, 1, 1);
insert into public.custom_food (user_id, id, version, name, serving_label, calories, protein, carbs, fat, created_at, updated_at)
values (tests.uid('a@test.dev'), 'c1', 1, 'C', '1', 1, 1, 1, 1, now(), now()), (tests.uid('b@test.dev'), 'c1', 1, 'C', '1', 1, 1, 1, 1, now(), now());
insert into public.saved_meal (user_id, id, version, name, makes, created_at, updated_at)
values (tests.uid('a@test.dev'), 'm1', 1, 'M', 1, now(), now()), (tests.uid('b@test.dev'), 'm1', 1, 'M', 1, now(), now());
insert into public.saved_meal_item (user_id, meal_id, id, position, name, calories, protein, carbs, fat)
values (tests.uid('a@test.dev'), 'm1', 'f1', 0, 'F', 1, 1, 1, 1), (tests.uid('b@test.dev'), 'm1', 'f1', 0, 'F', 1, 1, 1, 1);
insert into public.user_setting (user_id, key, version, value, updated_at)
values (tests.uid('a@test.dev'), 'food.prefs', 1, '{}', now()), (tests.uid('b@test.dev'), 'food.prefs', 1, '{}', now());
select tests.as_sync_writer('a@test.dev');
select results_eq($$select name from public.log_entry$$, array['A'], 'sync_writer sees only the caller''s rows');
select results_eq(format('select distinct user_id from public.%I', t), array[tests.uid('a@test.dev')],
                  t || ': sync_writer sees only the caller''s rows')
  from unnest(array['log_entry','log_item','custom_food','saved_meal','saved_meal_item','user_setting','sync_state']) t;
select throws_ok(format($$insert into public.custom_food (user_id, id, version, name, serving_label, calories, protein, carbs, fat, created_at, updated_at)
                          values (%L, 'x', 1, 'X', '1', 1, 1, 1, 1, now(), now())$$, tests.uid('b@test.dev')),
                 '42501', null, 'custom_food: no writing someone else''s rows');
select throws_ok(format($$insert into public.saved_meal (user_id, id, version, name, makes, created_at, updated_at)
                          values (%L, 'x', 1, 'X', 1, now(), now())$$, tests.uid('b@test.dev')),
                 '42501', null, 'saved_meal: no writing someone else''s rows');
select throws_ok(format($$insert into public.user_setting (user_id, key, version, value, updated_at)
                          values (%L, 'food.overrides', 1, '{}', now())$$, tests.uid('b@test.dev')),
                 '42501', null, 'user_setting: no writing someone else''s rows');
update public.sync_state set version = 99 where user_id = tests.uid('b@test.dev'); -- RLS filters it out silently
select throws_ok($$insert into public.log_entry (user_id, id, version, day, slot, time, name, created_at, updated_at)
                   values (tests.uid('b@test.dev'), 'x', 1, '2026-12-01', 'lunch', '12:30', 'X', now(), now())$$,
                 '42501', null, 'sync_writer cannot write into someone else''s rows');
reset role;
select is((select version from public.sync_state where user_id = tests.uid('b@test.dev')), 0::bigint,
          'sync_state: no touching someone else''s counter');

-- a cap is named predictably: the name is the rejection reason sync_push sends back
select throws_ok($$insert into public.log_entry (user_id, id, version, day, slot, time, name, created_at, updated_at)
                   values (tests.uid('a@test.dev'), 'e2', 1, '2026-12-01', 'lunch', '12:30', repeat('n', 121), now(), now())$$,
                 '23514', 'new row for relation "log_entry" violates check constraint "log_entry_name_check"',
                 'the name cap is log_entry_name_check');

select * from finish();
rollback;
