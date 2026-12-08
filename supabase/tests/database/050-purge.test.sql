begin;
select plan(12);

select tests.create_user('a@test.dev');
select tests.create_user('b@test.dev');

-- A: a live meal (old), a saved meal deleted 190 days ago, a meal deleted 181 days ago with two
-- foods, and a meal the phone says it deleted a year ago that only reached the server 10 days ago.
insert into public.log_entry (user_id, id, version, day, slot, time, name, created_at, updated_at, server_updated_at, deleted_at) values
  (tests.uid('a@test.dev'), 'l1', 1, '2026-01-01', 'lunch', '12:30', 'Live', now(), now(), now() - interval '400 days', null),
  (tests.uid('a@test.dev'), 't1', 3, '2026-01-01', 'lunch', '12:30', 'Old', now(), now(), now() - interval '181 days', now() - interval '181 days'),
  (tests.uid('a@test.dev'), 't2', 4, '2026-01-01', 'lunch', '12:30', 'Late', now(), now(), now() - interval '10 days', now() - interval '365 days');
insert into public.log_item (user_id, entry_id, id, position, name, calories, protein, carbs, fat) values
  (tests.uid('a@test.dev'), 't1', 'f1', 0, 'Food 1', 100, 5, 10, 2),
  (tests.uid('a@test.dev'), 't1', 'f2', 1, 'Food 2', 100, 5, 10, 2);
insert into public.saved_meal (user_id, id, version, name, makes, created_at, updated_at, server_updated_at, deleted_at) values
  (tests.uid('a@test.dev'), 'sm', 2, 'Porridge', 2, now(), now(), now() - interval '190 days', now() - interval '190 days');
insert into public.saved_meal_item (user_id, meal_id, id, position, name, calories, protein, carbs, fat) values
  (tests.uid('a@test.dev'), 'sm', 'f1', 0, 'Oats', 300, 10, 50, 5);
-- B: a custom food deleted 300 days ago and a meal deleted 200 days ago.
insert into public.custom_food (user_id, id, version, name, serving_label, calories, protein, carbs, fat, created_at, updated_at, server_updated_at, deleted_at) values
  (tests.uid('b@test.dev'), 'cf', 1, 'Oat bar', '1 bar', 150, 4, 25, 5, now(), now(), now() - interval '300 days', now() - interval '300 days');
insert into public.log_entry (user_id, id, version, day, slot, time, name, created_at, updated_at, server_updated_at, deleted_at) values
  (tests.uid('b@test.dev'), 'tb', 2, '2026-01-01', 'lunch', '12:30', 'B old', now(), now(), now() - interval '200 days', now() - interval '200 days');
update public.sync_state set record_count = 4 where user_id = tests.uid('a@test.dev');
update public.sync_state set record_count = 2 where user_id = tests.uid('b@test.dev');

select is(private.purge_tombstones(), 4, 'four old deletions are purged');
select is((select array_agg(id order by id) from public.log_entry where user_id = tests.uid('a@test.dev')), array['l1', 't2'],
          'purging goes by server time, never the phone''s deleted_at');
select is((select count(*) from public.log_item where entry_id = 't1'), 0::bigint, 'their foods go too');
select is((select count(*) from public.saved_meal_item where meal_id = 'sm') + (select count(*) from public.saved_meal where id = 'sm'),
          0::bigint, 'saved meals and their ingredients are purged the same way');
select is((select min_cursor from public.sync_state where user_id = tests.uid('a@test.dev')), 3::bigint,
          'min_cursor rises to the highest purged version');
select is((select min_cursor from public.sync_state where user_id = tests.uid('b@test.dev')), 2::bigint, 'per person');
select is((select record_count from public.sync_state where user_id = tests.uid('a@test.dev')), 2, 'the quota count drops');
select is((select record_count from public.sync_state where user_id = tests.uid('b@test.dev')), 0, 'for each person');

-- min_cursor never goes down
update public.sync_state set min_cursor = 10 where user_id = tests.uid('a@test.dev');
insert into public.log_entry (user_id, id, version, day, slot, time, name, created_at, updated_at, server_updated_at, deleted_at) values
  (tests.uid('a@test.dev'), 't3', 5, '2026-01-01', 'lunch', '12:30', 'Old', now(), now(), now() - interval '200 days', now() - interval '200 days');
select is(private.purge_tombstones(), 1, 'a later purge finds the next one');
select is((select min_cursor from public.sync_state where user_id = tests.uid('a@test.dev')), 10::bigint, 'min_cursor never goes down');

select tests.as_user('a@test.dev');
select throws_ok($$select private.purge_tombstones()$$, '42501', null, 'people cannot run the purge');
reset role;

-- Review Focus 1: when the person's last change was a deletion that's since been purged, a pull
-- that runs to the end must leave a cursor at or above min_cursor, or every later pull resets.
select tests.create_user('c@test.dev');
select tests.as_user('c@test.dev');
select tests.push(tests.entry('k1', '2026-12-01T10:00:00.000Z'), tests.entry('k2', '2026-12-01T10:00:00.000Z')); -- v1
select tests.push(tests.entry('k2', '2026-12-01T11:00:00.000Z', 'Toast', '2026-12-01T11:00:00.000Z'));          -- v2 deletes k2
reset role;
update public.log_entry set server_updated_at = now() - interval '200 days' where user_id = tests.uid('c@test.dev') and id = 'k2';
select private.purge_tombstones(); -- min_cursor = 2, and nothing left at version 2
select tests.as_user('c@test.dev');
select is(public.sync_pull((public.sync_pull(0, '', '', 500) -> 'next' ->> 'version')::bigint,
                           public.sync_pull(0, '', '', 500) -> 'next' ->> 'kind',
                           public.sync_pull(0, '', '', 500) -> 'next' ->> 'id', 500) ->> 'reset',
          'false', 'a pull that ran to the end after a purge doesn''t reset next time');
reset role;

select * from finish();
rollback;
