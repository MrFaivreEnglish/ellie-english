-- The owner can reset a student's XP from Studio (a student who cheated their XP up). The app keeps the larger
-- of the phone's XP and the account's, so a reset alone would come straight back from the phone: the reset is
-- stamped, the app takes the account's figure once it sees a stamp it has not seen yet and says so, and until
-- then XP that phone sends is ignored (an older app that does not know about resets cannot undo one).

alter table public.student_profiles
  add column if not exists xp_reset_at timestamptz,
  add column if not exists xp_reset_seen timestamptz;

create or replace function public.protect_student_xp_reset()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- The owner (service role) sets the stamp; a student cannot change it.
  if auth.uid() is null then
    return new;
  end if;

  new.xp_reset_at := old.xp_reset_at;

  if old.xp_reset_at is not null and new.xp_reset_seen is distinct from old.xp_reset_at then
    new.xp := old.xp;
    new.xp_reset_seen := old.xp_reset_seen;
  end if;

  return new;
end;
$$;

drop trigger if exists protect_student_xp_reset_trigger on public.student_profiles;
create trigger protect_student_xp_reset_trigger
before update on public.student_profiles
for each row
execute function public.protect_student_xp_reset();

-- Daily XP from a phone that has not taken the reset yet is skipped.
create or replace function public.skip_daily_xp_before_reset_seen()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if exists (
    select 1 from public.student_profiles p
    where p.id = new.user_id
      and p.xp_reset_at is not null
      and p.xp_reset_seen is distinct from p.xp_reset_at
  ) then
    return null;
  end if;

  return new;
end;
$$;

drop trigger if exists skip_daily_xp_before_reset_seen_trigger on public.student_daily_xp;
create trigger skip_daily_xp_before_reset_seen_trigger
before insert or update on public.student_daily_xp
for each row
execute function public.skip_daily_xp_before_reset_seen();
