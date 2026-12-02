-- Adds the "All time" board (scope 'all': every student by the total XP on their account) and
-- each row's total XP, from which the app works out the student's level.
-- Run after 20261029100000_leaderboard.sql.

create or replace function public.get_leaderboard(p_scope text default 'week')
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  paris_today date := (now() at time zone 'Europe/Paris')::date;
  week_start date := date_trunc('week', now() at time zone 'Europe/Paris')::date;
  year_start date := make_date(
    extract(year from paris_today)::integer - case when extract(month from paris_today) >= 9 then 0 else 1 end,
    9,
    1
  );
  from_day date;
  until_day date;
  result jsonb;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  if p_scope not in ('week', 'year', 'all') then
    raise exception 'Unknown leaderboard';
  end if;

  if p_scope = 'week' then
    from_day := week_start;
    until_day := week_start + 7;
  elsif p_scope = 'year' then
    from_day := year_start;
    until_day := (year_start + interval '1 year')::date;
  end if;

  with scores as (
    select
      p.id,
      p.display_name,
      greatest(coalesce(p.xp, 0), 0)::integer as total_xp,
      case
        when p_scope = 'all' then greatest(coalesce(p.xp, 0), 0)::integer
        else coalesce((
          select sum(d.xp)
          from public.student_daily_xp d
          where d.user_id = p.id and d.day >= from_day and d.day < until_day
        ), 0)::integer
      end as xp
    from public.student_profiles p
    where not p.hide_from_leaderboard
  ),
  ranked as (
    select
      s.*,
      row_number() over (order by s.xp desc, lower(s.display_name), s.id)::integer as place
    from scores s
    -- Only students who earned XP in this period are ranked, so students who stopped last year do not fill the board.
    -- The student looking is always on it, even with nothing yet.
    where s.xp > 0 or s.id = me
  ),
  mine as (
    select place from ranked where id = me
  )
  select jsonb_build_object(
    'scope', p_scope,
    'weekStart', week_start,
    'yearStart', year_start,
    'total', (select count(*) from ranked),
    'hidden', exists (
      select 1 from public.student_profiles where id = me and hide_from_leaderboard
    ),
    'mePlace', (select place from mine),
    'rows', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'place', r.place,
          'name', public.leaderboard_name(r.display_name),
          'xp', r.xp,
          'totalXp', r.total_xp,
          'me', r.id = me,
          'key', left(md5(r.id::text), 8),
          'avatarId', (
            select i.value->>'accountAvatarId' from public.student_progress_items i
            where i.user_id = r.id and i.type = 'achievement' and i.item_key = 'account_preferences'
          ),
          'colorId', (
            select i.value->>'accountAvatarColorId' from public.student_progress_items i
            where i.user_id = r.id and i.type = 'achievement' and i.item_key = 'account_preferences'
          )
        )
        order by r.place
      )
      from ranked r
      where r.place <= 20
         or abs(r.place - coalesce((select place from mine), -100)) <= 2
    ), '[]'::jsonb)
  )
  into result;

  return result;
end;
$$;

revoke all on function public.get_leaderboard(text) from public;
grant execute on function public.get_leaderboard(text) to authenticated;
