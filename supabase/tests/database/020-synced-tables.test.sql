begin;
select plan(24);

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
select tests.as_sync_writer('a@test.dev');
select results_eq($$select name from public.log_entry$$, array['A'], 'sync_writer sees only the caller''s rows');
select throws_ok($$insert into public.log_entry (user_id, id, version, day, slot, time, name, created_at, updated_at)
                   values (tests.uid('b@test.dev'), 'x', 1, '2026-12-01', 'lunch', '12:30', 'X', now(), now())$$,
                 '42501', null, 'sync_writer cannot write into someone else''s rows');
reset role;

-- a cap is named predictably: the name is the rejection reason sync_push sends back
select throws_ok($$insert into public.log_entry (user_id, id, version, day, slot, time, name, created_at, updated_at)
                   values (tests.uid('a@test.dev'), 'e2', 1, '2026-12-01', 'lunch', '12:30', repeat('n', 121), now(), now())$$,
                 '23514', 'new row for relation "log_entry" violates check constraint "log_entry_name_check"',
                 'the name cap is log_entry_name_check');

select * from finish();
rollback;
