create or replace function public.my_weeks_won()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
  from public.leaderboard_week_places
  where user_id = auth.uid() and place = 1
$$;

revoke all on function public.my_weeks_won() from public, anon;
grant execute on function public.my_weeks_won() to authenticated;
