create or replace function public.limit_student_daily_xp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'Europe/Paris')::date;
  last_week date := date_trunc('week', now() at time zone 'Europe/Paris')::date - 7;
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.day := old.day;
  end if;

  if new.day > today + 1 or new.day < last_week then
    return null;
  end if;

  if tg_op = 'UPDATE' then
    new.xp := greatest(new.xp, old.xp);
  end if;

  new.updated_at := now();
  return new;
end;
$$;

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
  where s.xp > 0 and not p.hide_from_leaderboard;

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
