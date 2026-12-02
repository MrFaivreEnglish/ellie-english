-- Words a student's username or name cannot contain, edited by the owner from Studio (Leaderboard page).
-- The app asks public.student_name_is_blocked before creating an account, signing in or changing a name,
-- and a trigger refuses a blocked name if an older app skips that. A student whose saved name is blocked is
-- banned (20261202120000_ban_blocked_names.sql). The rules mirror features/account/nameFilter.ts, checked by __tests__/nameFilter.test.ts.
--   part:  blocked anywhere in the name
--   exact: blocked only as a whole word
--   allow: a whole name that is fine even though it contains a blocked part ("dickson")

create table if not exists public.student_name_rules (
  word text primary key check (word ~ '^[a-z]{2,40}$'),
  kind text not null check (kind in ('part', 'exact', 'allow')),
  created_at timestamptz not null default now()
);

-- No policies: only the functions below and the owner's Studio (service role) read or change it.
alter table public.student_name_rules enable row level security;

insert into public.student_name_rules (word, kind) values
  ('asshole', 'part'), ('bastard', 'part'), ('batard', 'part'), ('batarde', 'part'), ('bitch', 'part'), ('bollocks', 'part'),
  ('boob', 'part'), ('bordel', 'part'), ('bouffon', 'part'), ('bouffonne', 'part'), ('bougnoul', 'part'), ('branler', 'part'),
  ('branleur', 'part'), ('branleuse', 'part'), ('bicot', 'part'), ('cannabis', 'part'), ('chibre', 'part'), ('chinetoque', 'part'),
  ('cocaine', 'part'), ('connard', 'part'), ('connarde', 'part'), ('connasse', 'part'), ('couillon', 'part'), ('crap', 'part'),
  ('cunt', 'part'), ('damn', 'part'), ('dick', 'part'), ('dildo', 'part'), ('encule', 'part'), ('enculee', 'part'),
  ('enculer', 'part'), ('enfoire', 'part'), ('faggot', 'part'), ('fdp', 'part'), ('filsdepute', 'part'), ('fuck', 'part'),
  ('fuk', 'part'), ('gouine', 'part'), ('grognasse', 'part'), ('hentai', 'part'), ('hitler', 'part'), ('horny', 'part'),
  ('jizz', 'part'), ('kkk', 'part'), ('merde', 'part'), ('milf', 'part'), ('nazi', 'part'), ('negre', 'part'),
  ('negro', 'part'), ('nigga', 'part'), ('nigger', 'part'), ('niktamere', 'part'), ('niquer', 'part'), ('niakoue', 'part'),
  ('ntm', 'part'), ('onlyfans', 'part'), ('pedophil', 'part'), ('penis', 'part'), ('petasse', 'part'), ('porn', 'part'),
  ('pouffiasse', 'part'), ('poufiasse', 'part'), ('pussy', 'part'), ('putain', 'part'), ('retarded', 'part'), ('salaud', 'part'),
  ('salope', 'part'), ('sexe', 'part'), ('sexy', 'part'), ('shit', 'part'), ('slut', 'part'), ('suceur', 'part'),
  ('suceuse', 'part'), ('tafiole', 'part'), ('tamere', 'part'), ('tapette', 'part'), ('teub', 'part'), ('titties', 'part'),
  ('twat', 'part'), ('vagin', 'part'), ('wank', 'part'), ('whore', 'part'), ('xxx', 'part'), ('youpin', 'part'),
  ('zizi', 'part'), ('anal', 'exact'), ('anus', 'exact'), ('ass', 'exact'), ('bite', 'exact'), ('catin', 'exact'),
  ('chatte', 'exact'), ('cock', 'exact'), ('con', 'exact'), ('conne', 'exact'), ('couille', 'exact'), ('couilles', 'exact'),
  ('cul', 'exact'), ('cum', 'exact'), ('fag', 'exact'), ('fion', 'exact'), ('heil', 'exact'), ('kys', 'exact'),
  ('nik', 'exact'), ('nique', 'exact'), ('pd', 'exact'), ('pede', 'exact'), ('pedo', 'exact'), ('prick', 'exact'),
  ('pute', 'exact'), ('rape', 'exact'), ('rapist', 'exact'), ('retard', 'exact'), ('salop', 'exact'), ('sex', 'exact'),
  ('tg', 'exact'), ('tits', 'exact'), ('zob', 'exact')
on conflict (word) do nothing;

-- Lowered, accents removed, look-alike characters read as letters.
create or replace function public.fold_student_name(p_name text)
returns text
language sql
immutable
as $$
  select translate(
    lower(replace(replace(replace(replace(coalesce(p_name, ''), 'œ', 'oe'), 'Œ', 'oe'), 'æ', 'ae'), 'Æ', 'ae')),
    'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ0@1!|3457$',
    'aaaaaaceeeeiiiinooooouuuuyyooiiieasts'
  )
$$;

-- The rule word a name breaks, or null when it is fine.
create or replace function public.student_name_blocked_by(p_name text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  folded text := public.fold_student_name(btrim(coalesce(p_name, '')));
  compact text := regexp_replace(folded, '[^a-z]', '', 'g');
  squashed text := regexp_replace(compact, '([a-z])\1+', '\1', 'g');
  tokens text[] := regexp_split_to_array(folded, '[^a-z]+');
  hit text;
begin
  if compact = '' then
    return null;
  end if;

  if exists (select 1 from public.student_name_rules where kind = 'allow' and word = compact) then
    return null;
  end if;

  select r.word into hit
  from public.student_name_rules r
  where (
      r.kind = 'part'
      and (
        position(r.word in compact) > 0
        or (
          length(regexp_replace(r.word, '([a-z])\1+', '\1', 'g')) >= 4
          and position(regexp_replace(r.word, '([a-z])\1+', '\1', 'g') in squashed) > 0
        )
      )
    )
    or (r.kind = 'exact' and (r.word = compact or r.word = any(tokens)))
  order by r.word
  limit 1;

  return hit;
end;
$$;

create or replace function public.student_name_is_blocked(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.student_name_blocked_by(p_name) is not null
$$;

revoke all on function public.student_name_blocked_by(text) from public, anon, authenticated;
grant execute on function public.student_name_blocked_by(text) to service_role;
revoke all on function public.student_name_is_blocked(text) from public;
grant execute on function public.student_name_is_blocked(text) to anon, authenticated, service_role;

-- Students whose saved username or name is blocked, for the owner's leaderboard.
create or replace function public.student_profiles_with_blocked_names()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.student_profiles
  where public.student_name_is_blocked(username) or public.student_name_is_blocked(display_name)
$$;

revoke all on function public.student_profiles_with_blocked_names() from public, anon, authenticated;
grant execute on function public.student_profiles_with_blocked_names() to service_role;

-- A student cannot save a blocked name, even from an app that does not ask first. Only a name that changes is
-- checked, so a student whose old name became blocked can still sync XP. The owner (service role) is not checked.
create or replace function public.check_student_profile_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if (tg_op = 'INSERT' or new.username is distinct from old.username) and public.student_name_is_blocked(new.username) then
    raise exception 'student_name_not_allowed';
  end if;

  if (tg_op = 'INSERT' or new.display_name is distinct from old.display_name) and public.student_name_is_blocked(new.display_name) then
    raise exception 'student_name_not_allowed';
  end if;

  return new;
end;
$$;

drop trigger if exists check_student_profile_name_trigger on public.student_profiles;
create trigger check_student_profile_name_trigger
before insert or update of username, display_name on public.student_profiles
for each row
execute function public.check_student_profile_name();
