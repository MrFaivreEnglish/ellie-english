alter table public.original_daily
  add column if not exists account_opens integer not null default 0 check (account_opens >= 0);

drop function if exists public.record_original_open();

create or replace function public.record_original_open(p_account boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.original_daily (day, opens, account_opens)
  values ((now() at time zone 'utc')::date, 1, case when coalesce(p_account, false) then 1 else 0 end)
  on conflict (day) do update set
    opens = public.original_daily.opens + 1,
    account_opens = public.original_daily.account_opens + case when coalesce(p_account, false) then 1 else 0 end;
end;
$$;

revoke all on function public.record_original_open(boolean) from public;
grant execute on function public.record_original_open(boolean) to anon, authenticated;
