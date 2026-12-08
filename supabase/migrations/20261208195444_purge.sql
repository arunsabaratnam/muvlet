-- Deletions are kept as tombstones so every phone hears about them, then purged after 180 days by
-- the server's clock (spec §11.5). Purging by the phone's deleted_at would let a phone with a
-- back-dated clock get a deletion purged before other phones had seen it.
--
-- Each affected person's min_cursor rises to the highest version purged. A phone whose cursor is
-- below that may have missed a deletion, so sync_pull tells it to start again (reset).
-- Runs as postgres (the table owner), weekly from pg_cron once that's scheduled (spec Phase 5).
create function private.purge_tombstones(keep interval default interval '180 days') returns integer
language plpgsql set search_path = '' as $$
declare
  purged int;
begin
  with gone_entries as (
    delete from public.log_entry where deleted_at is not null and server_updated_at < now() - keep
    returning user_id, version
  ), gone_foods as (
    delete from public.custom_food where deleted_at is not null and server_updated_at < now() - keep
    returning user_id, version
  ), gone_meals as (
    delete from public.saved_meal where deleted_at is not null and server_updated_at < now() - keep
    returning user_id, version
  ), gone as (
    select * from gone_entries union all select * from gone_foods union all select * from gone_meals
  ), per_person as (
    select user_id, max(version) as top, count(*) as n from gone group by user_id
  ), counters as (
    update public.sync_state s
       set min_cursor = greatest(s.min_cursor, p.top),
           record_count = greatest(s.record_count - p.n, 0)
      from per_person p
     where s.user_id = p.user_id
    returning 1
  )
  select count(*) into purged from gone;
  return purged;
end
$$;

revoke execute on function private.purge_tombstones(interval) from public, anon, authenticated, sync_writer;
