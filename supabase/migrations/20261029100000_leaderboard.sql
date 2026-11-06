alter table public.student_profiles
  add column if not exists hide_from_leaderboard boolean not null default false;
drop trigger if exists limit_student_xp_gain_trigger on public.student_profiles;
drop function if exists public.limit_student_xp_gain();
alter table public.student_profiles
  drop column if exists xp_budget,
  drop column if exists xp_budget_at;

create table if not exists public.student_daily_xp (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  xp integer not null default 0 check (xp >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

create index if not exists student_daily_xp_day_idx on public.student_daily_xp (day);

alter table public.student_daily_xp enable row level security;

drop policy if exists "Students can read own daily xp" on public.student_daily_xp;
create policy "Students can read own daily xp"
on public.student_daily_xp
for select
using (auth.uid() = user_id);

drop policy if exists "Students can create own daily xp" on public.student_daily_xp;
create policy "Students can create own daily xp"
on public.student_daily_xp
for insert
with check (auth.uid() = user_id);

drop policy if exists "Students can update own daily xp" on public.student_daily_xp;
create policy "Students can update own daily xp"
on public.student_daily_xp
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Students can delete own daily xp" on public.student_daily_xp;
create policy "Students can delete own daily xp"
on public.student_daily_xp
for delete
using (auth.uid() = user_id);

create or replace function public.limit_student_daily_xp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'Europe/Paris')::date;
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.day := old.day;
  end if;

  if new.day > today + 1 or new.day < today - 7 then
    raise exception 'That day is outside the leaderboard window';
  end if;

  if tg_op = 'UPDATE' then
    new.xp := greatest(new.xp, old.xp);
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists limit_student_daily_xp_trigger on public.student_daily_xp;
create trigger limit_student_daily_xp_trigger
before insert or update on public.student_daily_xp
for each row
execute function public.limit_student_daily_xp();
create or replace function public.leaderboard_name(p_name text)
returns text
language sql
immutable
as $$
  select case
    when p_name ~* '@|gmail|googlemail|hotmail|outlook|yahoo|icloud|proton|wanadoo|laposte|\.(com|fr|net|org|edu|be|ch|eu)([^a-z]|$)'
      then upper(left(btrim(p_name), 1)) || '•••'
    else p_name
  end
$$;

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

  if p_scope not in ('week', 'year') then
    raise exception 'Unknown leaderboard';
  end if;

  if p_scope = 'week' then
    from_day := week_start;
    until_day := week_start + 7;
  else
    from_day := year_start;
    until_day := (year_start + interval '1 year')::date;
  end if;

  with scores as (
    select
      p.id,
      p.display_name,
      coalesce((
        select sum(d.xp)
        from public.student_daily_xp d
        where d.user_id = p.id and d.day >= from_day and d.day < until_day
      ), 0)::integer as xp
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

-- To credit the XP students already have to this school year, run 20261030100000_seed_school_year_xp.sql afterwards.
