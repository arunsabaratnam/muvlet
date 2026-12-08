begin;
select plan(32);

select tests.create_user('a@test.dev');
select tests.create_user('b@test.dev');
select tests.as_user('a@test.dev');

-- applied, first version
select is(tests.push(tests.entry('e1', '2026-12-01T10:00:00.000Z')),
  '{"version":1,"results":[{"kind":"log_entry","id":"e1","status":"applied","updated_at":"2026-12-01T10:00:00.000Z"}]}'::jsonb,
  'a first push applies at version 1');

-- newer wins, older loses with the winner, ties go to arrival
select is(tests.push(tests.entry('e1', '2026-12-01T11:00:00.000Z', 'Eggs'))->'results'->0->>'status', 'applied',
  'a newer edit wins');
select is(tests.push(tests.entry('e1', '2026-12-01T10:00:00.000Z', 'Old'))->'results'->0,
  jsonb_build_object('kind', 'log_entry', 'id', 'e1', 'status', 'lost',
                     'winner', tests.entry('e1', '2026-12-01T11:00:00.000Z', 'Eggs') || '{"version":2}'::jsonb),
  'an older edit loses and gets the winner, foods included');
select is(tests.push(tests.entry('e1', '2026-12-01T11:00:00.000Z', 'Tie'))->'results'->0->>'status', 'applied',
  'a tie goes to the later arrival');

-- a future time is clamped, and the exact stored string comes back
select is(tests.push(tests.entry('e2', '2031-01-01T00:00:00.000Z'))->'results'->0->>'updated_at',
  to_char(date_trunc('milliseconds', now() + interval '2 minutes') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'a future time is clamped to now + 2 min, exactly');

-- delete, then undo
select is(tests.push(tests.entry('e1', '2026-12-01T12:00:00.000Z', 'Tie', '2026-12-01T12:00:00.000Z'))->'results'->0->>'status',
  'applied', 'a delete applies');
reset role;
select isnt((select deleted_at from public.log_entry where user_id = tests.uid('a@test.dev') and id = 'e1'), null::timestamptz,
  'the delete is stored');
select tests.as_user('a@test.dev');
select is(tests.push(tests.entry('e1', '2026-12-01T13:00:00.000Z', 'Tie'))->'results'->0->>'status', 'applied',
  'an undo after it wins');
reset role;
select is((select deleted_at from public.log_entry where user_id = tests.uid('a@test.dev') and id = 'e1'), null::timestamptz,
  'the undo clears it');
select tests.as_user('a@test.dev');

-- foods are replaced wholesale
select tests.push(tests.entry('e1', '2026-12-01T14:00:00.000Z', 'Tie', null, 3));
select tests.push(tests.entry('e1', '2026-12-01T15:00:00.000Z', 'Tie', null, 1));

-- replay
select is(tests.push(tests.entry('e3', '2026-12-01T10:00:00.000Z'))->'results',
          tests.push(tests.entry('e3', '2026-12-01T10:00:00.000Z'))->'results',
          'a replayed push gets the same verdict');

-- each bad record is rejected with its reason, without blocking the rest
select is(jsonb_path_query_array(tests.push(
    tests.entry('ok1', '2026-12-01T10:00:00.000Z'),
    tests.entry('long', '2026-12-01T10:00:00.000Z', repeat('n', 121)),
    jsonb_set(tests.entry('badfood', '2026-12-01T10:00:00.000Z'), '{items,0,calories}', '-1'),
    tests.entry('ok2', '2026-12-01T10:00:00.000Z'),
    tests.entry('many', '2026-12-01T10:00:00.000Z', 'Toast', null, 101),
    '{"kind":"banana","id":"x","updated_at":"2026-12-01T10:00:00.000Z","data":{}}'::jsonb,
    tests.setting('device.theme', '2026-12-01T10:00:00.000Z', '"dark"'),
    jsonb_set(tests.entry('date', '2026-12-01T10:00:00.000Z'), '{data,day}', '"not-a-date"')),
  '$.results[*].reason'),
  '["log_entry_name_check","log_item_calories_check","too_many_items","unknown_kind","unknown_setting","bad_value"]'::jsonb,
  'each bad record is rejected with its reason');
reset role;
select is((select array_agg(id order by id) from public.log_entry
            where user_id = tests.uid('a@test.dev') and id in ('ok1', 'ok2', 'long', 'badfood')),
          array['ok1', 'ok2'], 'the good records around them applied');
select is((select count(*) from public.log_item where entry_id = 'badfood'), 0::bigint,
          'a bad food rejects its meal, leaving nothing');
select is((select count(*) from public.log_item where user_id = tests.uid('a@test.dev') and entry_id = 'e1'), 1::bigint,
          'foods are replaced wholesale');

-- quota blocks only new records
update public.sync_state set record_count = 100000 where user_id = tests.uid('a@test.dev');
select tests.as_user('a@test.dev');
select is(tests.push(tests.entry('new', '2026-12-01T10:00:00.000Z'))->'results'->0->>'reason', 'over_quota',
  'a new record over quota is rejected');
select is(tests.push(tests.entry('e1', '2026-12-02T00:00:00.000Z', 'Tie', '2026-12-02T00:00:00.000Z'))->'results'->0->>'status',
  'applied', 'quota blocks only new records');
reset role;
update public.sync_state set record_count = 0 where user_id = tests.uid('a@test.dev');
select tests.as_user('a@test.dev');

-- malformed calls fail whole
select throws_ok($$select public.sync_push('{}')$$, 'PT400', null, 'not an array');
select throws_ok($$select public.sync_push((select jsonb_agg(tests.entry('x' || g, '2026-12-01T10:00:00.000Z'))
                                            from generate_series(1, 201) g))$$, 'PT400', null, 'over 200 changes');
select throws_ok($$select public.sync_push('[{"kind":"log_entry","updated_at":"2026-12-01T10:00:00.000Z","data":{}}]')$$,
                 'PT400', null, 'missing id');
select throws_ok($$select public.sync_push('[1]')$$, 'PT400', null, 'a change that isn''t an object');
select throws_ok($$select public.sync_push('[{"kind":"log_entry","id":"x","updated_at":"2026-12-01T10:00:00.000Z","data":[]}]')$$,
                 'PT400', null, 'data that isn''t an object');
select is(public.sync_push('[]')->'results', '[]'::jsonb, 'an empty push is a no-op');

-- every kind maps
select is(jsonb_path_query_array(tests.push(
    tests.food('c1', '2026-12-01T10:00:00.000Z'),
    tests.meal('m1', '2026-12-01T10:00:00.000Z', 2),
    tests.setting('food.prefs', '2026-12-01T10:00:00.000Z', '{"units":"metric"}')),
  '$.results[*].status'), '["applied","applied","applied"]'::jsonb,
  'custom foods, saved meals and settings apply');

-- ids are per person
reset role;
select tests.as_user('b@test.dev');
select is(tests.push(tests.entry('e1', '2026-12-01T10:00:00.000Z', 'Bs'))->'results'->0->>'status', 'applied',
  'ids are per person');
reset role;
select is((select name from public.log_entry where user_id = tests.uid('a@test.dev') and id = 'e1'), 'Tie',
  'B''s push never touches A''s row');

-- the quota count follows records, not pushes
reset role;
select tests.create_user('r@test.dev');
select tests.as_user('r@test.dev');
select tests.push(tests.entry('r1', '2026-12-01T10:00:00.000Z'));
reset role;
select is((select record_count from public.sync_state where user_id = tests.uid('r@test.dev')), 1, 'a new record counts once');
select tests.as_user('r@test.dev');
select tests.push(tests.entry('r1', '2026-12-01T10:00:00.000Z'));
reset role;
select is((select record_count from public.sync_state where user_id = tests.uid('r@test.dev')), 1, 'a replay doesn''t count again');
select tests.as_user('r@test.dev');
select tests.push(tests.entry('r2', '2026-12-01T10:00:00.000Z'), tests.entry('r2', '2026-12-01T10:00:00.000Z'));
reset role;
select is((select record_count from public.sync_state where user_id = tests.uid('r@test.dev')), 2,
          'a record sent twice in one push counts once');
select tests.as_user('r@test.dev');
select tests.push(tests.entry('r3', '2026-12-01T10:00:00.000Z', repeat('n', 121)));
reset role;
select is((select record_count from public.sync_state where user_id = tests.uid('r@test.dev')), 2, 'a rejected record doesn''t count');

-- deleting an account removes everything it synced, of every kind
select tests.create_user('del@test.dev');
select tests.as_user('del@test.dev');
select tests.push(tests.entry('d1', '2026-12-01T10:00:00.000Z'), tests.food('d2', '2026-12-01T10:00:00.000Z'),
                  tests.meal('d3', '2026-12-01T10:00:00.000Z'), tests.setting('food.prefs', '2026-12-01T10:00:00.000Z', '{}'));
reset role;
delete from auth.users where email = 'del@test.dev';
select is((select count(*) from public.log_entry       where user_id not in (select id from auth.users))
        + (select count(*) from public.log_item        where user_id not in (select id from auth.users))
        + (select count(*) from public.custom_food     where user_id not in (select id from auth.users))
        + (select count(*) from public.saved_meal      where user_id not in (select id from auth.users))
        + (select count(*) from public.saved_meal_item where user_id not in (select id from auth.users))
        + (select count(*) from public.user_setting    where user_id not in (select id from auth.users)),
          0::bigint, 'deleting an account removes everything it synced');

-- access
select tests.as_anon();
select throws_ok($$select public.sync_push('[]')$$, '42501', null, 'anon cannot push');
reset role;
select tests.create_user('gone@test.dev');
select tests.as_user('gone@test.dev');
reset role;
delete from auth.users where email = 'gone@test.dev';
select set_config('role', 'authenticated', true); -- the deleted person's claims are still set
select throws_ok($$select public.sync_push('[]')$$, 'PT404', 'no_account', 'a deleted account gets no_account');

select * from finish();
rollback;
