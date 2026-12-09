begin;
select plan(20);

select tests.create_user('a@test.dev');
select tests.create_user('b@test.dev');
select tests.as_user('a@test.dev');
select tests.push(tests.food('c1', '2026-12-01T10:00:00.000Z'),
                  tests.entry('e1', '2026-12-01T10:00:00.000Z'),
                  tests.entry('e2', '2026-12-01T10:00:00.000Z')); -- all version 1
select tests.push(tests.entry('e3', '2026-12-01T10:00:00.000Z')); -- version 2

-- keyset paging across a version boundary
select is(jsonb_path_query_array(public.sync_pull(0, '', '', 2), '$.changes[*].id'), '["c1","e1"]'::jsonb,
  'page 1 stops mid-version');
select is(public.sync_pull(0, '', '', 2) -> 'next', '{"version":1,"kind":"log_entry","id":"e1"}'::jsonb,
  'next is the last key');
select is(public.sync_pull(0, '', '', 2) ->> 'has_more', 'true', 'and says there is more');
select is(jsonb_path_query_array(public.sync_pull(1, 'log_entry', 'e1', 2), '$.changes[*].id'), '["e2","e3"]'::jsonb,
  'page 2 resumes with nothing skipped or repeated');
select is(public.sync_pull(1, 'log_entry', 'e1', 2) ->> 'has_more', 'false', 'and ends');

-- a pull returns exactly what was pushed, plus its version: precision, times, foods in order
select tests.push(jsonb_set(jsonb_set(jsonb_set(tests.entry('p1', '2026-12-01T11:00:00.000Z', 'Precise', null, 2),
  '{items,0,calories}', '123.4'), '{items,0,protein}', '0.30000000000000004'), '{items,1,fat}', '1e-7'));
select is((select c - 'version' from jsonb_array_elements(public.sync_pull(0, '', '', 500) -> 'changes') c
            where c ->> 'id' = 'p1'),
  jsonb_set(jsonb_set(jsonb_set(tests.entry('p1', '2026-12-01T11:00:00.000Z', 'Precise', null, 2),
  '{items,0,calories}', '123.4'), '{items,0,protein}', '0.30000000000000004'), '{items,1,fat}', '1e-7'),
  'a pull returns exactly what was pushed');
select ok(bool_and(c ->> 'updated_at' ~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$'), 'every time is in toISOString form')
  from jsonb_array_elements(public.sync_pull(0, '', '', 500) -> 'changes') c;

-- settings and deletions come back
select tests.push(tests.setting('food.prefs', '2026-12-01T10:00:00.000Z', '{"units":"metric"}'),
                  tests.entry('e1', '2026-12-01T12:00:00.000Z', 'Toast', '2026-12-01T12:00:00.000Z'));
select is((select c -> 'data' from jsonb_array_elements(public.sync_pull(0, '', '', 500) -> 'changes') c
            where c ->> 'kind' = 'setting'),
          '{"value":{"units":"metric"}}'::jsonb, 'settings come back with their value');
select is((select c ->> 'deleted_at' from jsonb_array_elements(public.sync_pull(0, '', '', 500) -> 'changes') c
            where c ->> 'id' = 'e1'),
          '2026-12-01T12:00:00.000Z', 'deletions come back as tombstones');

-- the page size is clamped
select is(jsonb_array_length(public.sync_pull(0, '', '', 0) -> 'changes'), 1, 'page 0 is treated as 1');

-- another person sees nothing of this
reset role;
select tests.as_user('b@test.dev');
select is(jsonb_array_length(public.sync_pull(0, '', '', 500) -> 'changes'), 0, 'another person sees nothing');
reset role;

-- rows above the counter are never returned
insert into public.log_entry (user_id, id, version, day, slot, time, name, created_at, updated_at)
values (tests.uid('a@test.dev'), 'future', 999, '2026-12-01', 'lunch', '12:30', 'F', now(), now());
update public.sync_state set min_cursor = 3 where user_id = tests.uid('a@test.dev');
select tests.as_user('a@test.dev');
select ok(not (public.sync_pull(0, '', '', 500) -> 'changes' @> '[{"id":"future"}]'),
  'rows above the counter are not returned');

-- reset
select is(public.sync_pull(2, 'log_entry', 'e3', 500) ->> 'reset', 'true', 'a cursor below min_cursor resets');
select is(jsonb_array_length(public.sync_pull(2, 'log_entry', 'e3', 500) -> 'changes'), 0, 'with no changes');
select is(public.sync_pull(0, '', '', 500) ->> 'reset', 'false', 'pull from zero never resets');
reset role;

-- one snapshot: sync_pull and everything it calls are STABLE. This stands in for spec §14's
-- "single snapshot under a concurrent push", which one pgTAP session can't stage: Postgres gives a
-- STABLE function's queries the calling statement's snapshot.
select is((select provolatile from pg_proc where oid = 'public.sync_pull(bigint,text,text,integer)'::regprocedure), 's',
  'sync_pull is STABLE: one snapshot');
select is((select provolatile from pg_proc where oid = 'private.record_json(uuid,text,text)'::regprocedure), 's',
  'and so is the record builder it calls');
select is((select provolatile from pg_proc where oid = 'private.iso(timestamptz)'::regprocedure), 's',
  'and the time formatter');

-- access
select tests.as_anon();
select throws_ok($$select public.sync_pull(0, '', '', 500)$$, '42501', null, 'anon cannot pull');
reset role;
select tests.create_user('gone@test.dev');
select tests.as_user('gone@test.dev');
reset role;
delete from auth.users where email = 'gone@test.dev';
select set_config('role', 'authenticated', true); -- the deleted person's claims are still set
select throws_ok($$select public.sync_pull(0, '', '', 500)$$, 'PT404', 'no_account', 'a deleted account gets no_account');

select * from finish();
rollback;
