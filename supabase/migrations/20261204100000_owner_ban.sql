-- The owner can ban a student from Studio, whatever their name. A banned account cannot sign in (the app signs it
-- out) and is left off every leaderboard, like an account whose name breaks the name filter
-- (20261202120000_ban_blocked_names.sql). Unbanning in Studio lifts it.

alter table public.student_profiles
  add column if not exists banned_at timestamptz;

-- The owner (service role) bans and unbans; a student cannot change it.
create or replace function public.protect_student_ban()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    new.banned_at := old.banned_at;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_student_ban_trigger on public.student_profiles;
create trigger protect_student_ban_trigger
before update on public.student_profiles
for each row
execute function public.protect_student_ban();

-- Usernames are unique, so the leaderboards, which call this with a profile's username and name, also leave out
-- a banned account.
create or replace function public.student_profile_is_banned(p_username text, p_display_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.student_name_is_blocked(p_username)
    or public.student_name_is_blocked(p_display_name)
    or exists (
      select 1 from public.student_profiles p
      where p.username = p_username and p.banned_at is not null
    )
$$;

revoke all on function public.student_profile_is_banned(text, text) from public, anon, authenticated;
grant execute on function public.student_profile_is_banned(text, text) to service_role;

create or replace function public.current_student_is_banned()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select p.banned_at is not null or public.student_profile_is_banned(p.username, p.display_name)
    from public.student_profiles p
    where p.id = auth.uid()
  ), false)
$$;

revoke all on function public.current_student_is_banned() from public, anon;
grant execute on function public.current_student_is_banned() to authenticated;
