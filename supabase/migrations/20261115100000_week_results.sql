create table if not exists public.leaderboard_weeks (
  week_start date primary key,
  total integer not null default 0,
  top jsonb not null default '[]'::jsonb,
  closed_at timestamptz not null default now()
);

create table if not exists public.leaderboard_week_places (
  week_start date not null references public.leaderboard_weeks(week_start) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  place integer not null,
  xp integer not null,
  primary key (week_start, user_id)
);

alter table public.leaderboard_weeks enable row level security;
alter table public.leaderboard_week_places enable row level security;

create or replace function public.close_leaderboard_week(p_week_start date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_week date := date_trunc('week', now() at time zone 'Europe/Paris')::date;
  created integer;
begin
  if extract(isodow from p_week_start) <> 1 then
    raise exception 'A leaderboard week starts on a Monday';
  end if;

  if p_week_start >= current_week then
    raise exception 'That week has not finished yet';
  end if;


  insert into public.leaderboard_weeks (week_start) values (p_week_start)
  on conflict (week_start) do nothing;
  get diagnostics created = row_count;
  if created = 0 then
    return;
  end if;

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

create or replace function public.get_week_results()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  last_week date := date_trunc('week', now() at time zone 'Europe/Paris')::date - 7;
  week_total integer;
  week_top jsonb;
  my_place integer;
  my_xp integer;
  previous_place integer;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  perform public.close_leaderboard_week(last_week);
  perform public.close_leaderboard_week(last_week - 7);

  select w.total, w.top into week_total, week_top
  from public.leaderboard_weeks w where w.week_start = last_week;

  select r.place, r.xp into my_place, my_xp
  from public.leaderboard_week_places r where r.week_start = last_week and r.user_id = me;

  select r.place into previous_place
  from public.leaderboard_week_places r where r.week_start = last_week - 7 and r.user_id = me;

  return jsonb_build_object(
    'weekStart', last_week,
    'hidden', exists (select 1 from public.student_profiles where id = me and hide_from_leaderboard),
    'place', my_place,
    'xp', coalesce(my_xp, 0),
    'total', coalesce(week_total, 0),
    'previousPlace', previous_place,
    'top', coalesce((
      select jsonb_agg(
        (t - 'userId') || jsonb_build_object('me', (t->>'userId')::uuid = me)
        order by (t->>'place')::integer
      )
      from jsonb_array_elements(coalesce(week_top, '[]'::jsonb)) t
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_week_results() from public;
grant execute on function public.get_week_results() to authenticated;
