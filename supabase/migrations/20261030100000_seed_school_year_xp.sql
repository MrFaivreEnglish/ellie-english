delete from public.student_daily_xp where day = date '2026-09-01';

insert into public.student_daily_xp (user_id, day, xp)
select
  p.id,
  date '2026-09-01',
  greatest(0, p.xp - coalesce((
    select sum(d.xp)
    from public.student_daily_xp d
    where d.user_id = p.id
  ), 0))::integer
from public.student_profiles p
where p.xp > 0
  and p.updated_at >= timestamptz '2026-09-01 00:00:00 Europe/Paris';
