-- sync_pull: everything of the caller's written after a cursor, a page at a time (spec §11.3; the
-- plan's shared contract).
--
-- The cursor is a keyset (version, kind, id), never a time. One push stamps up to 200 records with
-- the same version, so a page can end mid-version and the next one resumes exactly after its last
-- key. Kinds and ids compare byte by byte (collate "C"), so the order doesn't depend on the
-- database's locale.
--
-- STABLE: every query in here (and in record_json, also STABLE) reads one snapshot, so a page
-- never holds half of a push committing at the same moment. Rows above the person's counter are
-- left out as well.
create function public.sync_pull(after_version bigint, after_kind text, after_id text, page int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := private.uid();
  state public.sync_state;
  lim int := least(greatest(coalesce(page, 500), 1), 500);
  k record;
  n int := 0;
  more boolean := false;
  changes jsonb := '[]'::jsonb;
  next_version bigint := after_version;
  next_kind text := after_kind;
  next_id text := after_id;
begin
  select * into state from public.sync_state where user_id = uid;
  if not found then
    raise exception using errcode = 'PT404', message = 'no_account';
  end if;

  -- Deletions at or below min_cursor have been purged. A phone that pulled before then may have
  -- missed some, so it starts again from zero (spec §11.5). A phone already at zero hasn't missed
  -- anything: everything still here is what it needs.
  if after_version > 0 and after_version < state.min_cursor then
    return jsonb_build_object('changes', '[]'::jsonb,
                              'next', jsonb_build_object('version', after_version, 'kind', after_kind, 'id', after_id),
                              'has_more', false, 'reset', true);
  end if;

  for k in
    select keys.version, keys.kind, keys.id
      from (
        select version, 'custom_food'::text as kind, id from public.custom_food
         where user_id = uid and version >= after_version and version <= state.version
        union all
        select version, 'log_entry', id from public.log_entry
         where user_id = uid and version >= after_version and version <= state.version
        union all
        select version, 'saved_meal', id from public.saved_meal
         where user_id = uid and version >= after_version and version <= state.version
        union all
        select version, 'setting', key from public.user_setting
         where user_id = uid and version >= after_version and version <= state.version
      ) keys
     where (keys.version, keys.kind collate "C", keys.id collate "C") > (after_version, after_kind collate "C", after_id collate "C")
     order by keys.version, keys.kind collate "C", keys.id collate "C"
     limit lim + 1
  loop
    n := n + 1;
    if n > lim then
      more := true;
      exit;
    end if;
    changes := changes || jsonb_build_array(private.record_json(uid, k.kind, k.id));
    next_version := k.version;
    next_kind := k.kind;
    next_id := k.id;
  end loop;

  -- A pull that reached the end has seen everything up to the counter. If the last row it saw is
  -- below the counter (the newest versions were deletions since purged, or rewritten), move the
  -- cursor up to it: nothing in between exists in this snapshot, and later writes are numbered
  -- above it. Otherwise a finished pull could sit below min_cursor and reset every time.
  if not more and next_version < state.version then
    next_version := state.version;
    next_kind := '';
    next_id := '';
  end if;

  return jsonb_build_object('changes', changes,
                            'next', jsonb_build_object('version', next_version, 'kind', next_kind, 'id', next_id),
                            'has_more', more, 'reset', false);
end
$$;

grant create on schema public to sync_writer;
alter function public.sync_pull(bigint, text, text, int) owner to sync_writer;
revoke create on schema public from sync_writer;
revoke execute on function public.sync_pull(bigint, text, text, int) from public, anon;
grant execute on function public.sync_pull(bigint, text, text, int) to authenticated;
