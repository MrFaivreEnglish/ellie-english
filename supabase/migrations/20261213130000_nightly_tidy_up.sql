-- A nightly tidy-up, so the database stays small on the free plan (500 MB):
-- - crash reports older than 30 days (app_error_reports only ever grew);
-- - battles whose results have been final for an hour, with their entries (guests included: a guest is only
--   its entry, see 20261213100000_battle_guests_and_fairness.sql).
-- Battles are also tidied when one starts; this catches the days when none does.
-- It runs at 03:17 UTC every night through pg_cron, which the free plan includes.

create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.ellie_nightly_tidy_up()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.app_error_reports where created_at < now() - interval '30 days';
  delete from public.battles where public.battle_finish_deadline(closes_at) < now() - interval '1 hour';
end;
$$;

revoke all on function public.ellie_nightly_tidy_up() from public, anon, authenticated;

-- Scheduling again under the same name replaces the job, so running this migration twice is safe.
select cron.schedule('ellie-nightly-tidy-up', '17 3 * * *', $$select public.ellie_nightly_tidy_up()$$);
