-- A student whose saved username or name breaks the name filter (20261202100000_student_name_filter.sql) is
-- banned: the app refuses to sign them in and signs them out, and they are left off every leaderboard. Renaming
-- them in Studio, or allowing the name there, lifts the ban.

create or replace function public.student_profile_is_banned(p_username text, p_display_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.student_name_is_blocked(p_username) or public.student_name_is_blocked(p_display_name)
$$;

revoke all on function public.student_profile_is_banned(text, text) from public, anon, authenticated;
grant execute on function public.student_profile_is_banned(text, text) to service_role;

-- Asked by the app each time it loads the account.
create or replace function public.current_student_is_banned()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select public.student_profile_is_banned(p.username, p.display_name)
    from public.student_profiles p
    where p.id = auth.uid()
  ), false)
$$;

revoke all on function public.current_student_is_banned() from public, anon;
grant execute on function public.current_student_is_banned() to authenticated;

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
      and not public.student_profile_is_banned(p.username, p.display_name)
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

create or replace function public.close_leaderboard_week(p_week_start date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_week date := date_trunc('week', now() at time zone 'Europe/Paris')::date;
  closed timestamptz;
begin
  if extract(isodow from p_week_start) <> 1 then
    raise exception 'A leaderboard week starts on a Monday';
  end if;

  if p_week_start >= current_week then
    raise exception 'That week has not finished yet';
  end if;

  perform pg_advisory_xact_lock(hashtext('close_leaderboard_week'), (p_week_start - date '2000-01-03'));

  select w.closed_at into closed from public.leaderboard_weeks w where w.week_start = p_week_start;

  if closed is not null and not exists (
    select 1 from public.student_daily_xp d
    where d.day >= p_week_start and d.day < p_week_start + 7 and d.updated_at > closed
  ) then
    return;
  end if;

  insert into public.leaderboard_weeks (week_start, closed_at) values (p_week_start, now())
  on conflict (week_start) do update set closed_at = now();

  delete from public.leaderboard_week_places where week_start = p_week_start;
  insert into public.leaderboard_week_places (week_start, user_id, place, xp)
  select
    p_week_start,
    s.user_id,
    row_number() over (order by s.xp desc, lower(p.display_name), p.id)::integer,
    s.xp
  from (
    select d.user_id, sum(d.xp)::integer as xp
    from public.student_daily_xp d
    where d.day >= p_week_start and d.day < p_week_start + 7
    group by d.user_id
  ) s
  join public.student_profiles p on p.id = s.user_id
  where s.xp > 0 and not p.hide_from_leaderboard
    and not public.student_profile_is_banned(p.username, p.display_name);

  update public.leaderboard_weeks w
  set
    total = (select count(*) from public.leaderboard_week_places r where r.week_start = p_week_start),
    top = coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'place', r.place,
          'name', public.leaderboard_name(p.display_name),
          'xp', r.xp,
          'key', left(md5(r.user_id::text), 8),
          'userId', r.user_id,
          'avatarId', (
            select i.value->>'accountAvatarId' from public.student_progress_items i
            where i.user_id = r.user_id and i.type = 'achievement' and i.item_key = 'account_preferences'
          ),
          'colorId', (
            select i.value->>'accountAvatarColorId' from public.student_progress_items i
            where i.user_id = r.user_id and i.type = 'achievement' and i.item_key = 'account_preferences'
          )
        )
        order by r.place
      )
      from public.leaderboard_week_places r
      join public.student_profiles p on p.id = r.user_id
      where r.week_start = p_week_start and r.place <= 3
    ), '[]'::jsonb)
  where w.week_start = p_week_start;
end;
$$;

revoke all on function public.close_leaderboard_week(date) from public;
