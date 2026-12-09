-- A student can change their name once a week, so they cannot keep trying variants of a blocked word and the
-- leaderboard names stay recognisable. The first change after creating the account is free. The owner can rename
-- anyone from Studio at any time; that rename also starts the student's week.
-- The app reads the date in the error ("student_name_change_too_soon:<when>") to say when the next change is possible.

alter table public.student_profiles
  add column if not exists display_name_changed_at timestamptz;

create or replace function public.limit_student_name_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  next_change timestamptz;
begin
  -- Only this trigger sets the date, whatever the app sends.
  if new.display_name is not distinct from old.display_name then
    new.display_name_changed_at := old.display_name_changed_at;
    return new;
  end if;

  if auth.uid() is not null and old.display_name_changed_at is not null then
    next_change := old.display_name_changed_at + interval '7 days';
    if now() < next_change then
      raise exception 'student_name_change_too_soon:%', to_char(next_change at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
    end if;
  end if;

  new.display_name_changed_at := now();
  return new;
end;
$$;

drop trigger if exists limit_student_name_changes_trigger on public.student_profiles;
create trigger limit_student_name_changes_trigger
before update on public.student_profiles
for each row
execute function public.limit_student_name_changes();
