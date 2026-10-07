-- Usage numbers for the ORIGINAL Ellie (the one with no teacher code). Additive only.
--  * original_daily: one number per day, "how many times it was opened on a device".
--    No student, device or IP is stored, only the count. Read by the owner in Studio.

create table if not exists public.original_daily (
  day date primary key,
  opens integer not null default 0 check (opens >= 0)
);

alter table public.original_daily enable row level security;
revoke all on table public.original_daily from anon, authenticated;

-- Called by the app at most once per device per day.
create or replace function public.record_original_open()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.original_daily (day, opens)
  values ((now() at time zone 'utc')::date, 1)
  on conflict (day) do update set opens = public.original_daily.opens + 1;
end;
$$;

revoke all on function public.record_original_open() from public;
grant execute on function public.record_original_open() to anon, authenticated;
