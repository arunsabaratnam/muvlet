begin;
select plan(21);

select tests.create_user('a@test.dev', '{"name":"  Ada  "}');
select tests.create_user('b@test.dev', '{"full_name":"Grace Hopper"}');
select tests.create_user('c@test.dev', '{"name":"   "}');
select tests.create_user('d@test.dev', jsonb_build_object('name', repeat('x', 200)));

-- lifecycle
select is((select count(*) from public.profiles where user_id = tests.uid('a@test.dev')), 1::bigint, 'sign-up creates a profile');
select row_eq($$select version, min_cursor, record_count from public.sync_state where user_id = tests.uid('a@test.dev')$$,
              row(0::bigint, 0::bigint, 0), 'sign-up creates a zeroed sync counter');
select is((select display_name from public.profiles where user_id = tests.uid('a@test.dev')), 'Ada', 'names are trimmed and capped');
select is((select display_name from public.profiles where user_id = tests.uid('b@test.dev')), 'Grace Hopper', 'full_name is used when name is absent');
select is((select display_name from public.profiles where user_id = tests.uid('c@test.dev')), null, 'a blank name stores nothing');
select is((select char_length(display_name) from public.profiles where user_id = tests.uid('d@test.dev')), 60, 'a 200-character name still signs up');

-- the role
select is((select rolbypassrls from pg_roles where rolname = 'sync_writer'), false, 'sync_writer cannot bypass RLS');
select is((select rolcanlogin from pg_roles where rolname = 'sync_writer'), false, 'sync_writer cannot log in');

-- the sync counter: only sync_writer touches it
select table_privs_are('public', 'sync_state', 'anon', array[]::text[], 'sync_state: anon has nothing');
select table_privs_are('public', 'sync_state', 'authenticated', array[]::text[], 'sync_state: authenticated has nothing');
select table_privs_are('public', 'sync_state', 'sync_writer', array['INSERT','SELECT','UPDATE'], 'sync_state: sync_writer reads and writes');

-- profiles: own row only
select tests.as_user('a@test.dev');
select results_eq($$select user_id from public.profiles$$, array[tests.uid('a@test.dev')], 'a person sees only their own profile');
update public.profiles set display_name = 'hacked' where user_id = tests.uid('b@test.dev');
select lives_ok($$update public.profiles set display_name = 'Ada L' where user_id = tests.uid('a@test.dev')$$, 'a person can rename themselves');
select throws_ok($$update public.profiles set user_id = tests.uid('b@test.dev')$$, '42501', null, 'user_id cannot be changed');
select throws_ok($$insert into public.profiles (user_id) values (gen_random_uuid())$$, '42501', null, 'profiles cannot be inserted');
select throws_ok($$delete from public.profiles$$, '42501', null, 'profiles cannot be deleted');
select throws_ok($$select * from public.sync_state$$, '42501', null, 'the sync counter is not readable');
reset role;
select is((select display_name from public.profiles where user_id = tests.uid('b@test.dev')), 'Grace Hopper', 'nobody can rename someone else');
select tests.as_anon();
select throws_ok($$select * from public.profiles$$, '42501', null, 'anon reads nothing');
reset role;

-- deletion cascades
delete from auth.users where id = tests.uid('a@test.dev');
select is((select count(*) from public.profiles where display_name = 'Ada L'), 0::bigint, 'deleting the user deletes the profile');
select is((select count(*) from public.sync_state s where not exists (select 1 from auth.users u where u.id = s.user_id)),
          0::bigint, 'and the sync counter');

select * from finish();
rollback;
