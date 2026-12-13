-- Battles, fairer for players, and open to players without an account:
-- - each player has 5 minutes from joining to finish, so a long battle joined late can still be finished;
--   the battle itself stays open 5 minutes for joining, and results are final 5 minutes after it closes;
-- - joining again while that time runs returns the same game (a lost reply or a slip of the back button
--   does not cost the try); the clock still counts from the first join;
-- - a reported time cannot be more than 10 seconds shorter than the server saw (was 30);
-- - a code drawn twice at the same moment is drawn again instead of failing;
-- - battles are deleted an hour after their results are final (was 3 days), so the limit on starting them
--   becomes 10 an hour (was 30 a day, which counted rows that are now gone);
-- - guests: a phone without an account can join (never start) a battle. It makes a random code once and
--   keeps it (features/battle/battleApi.ts); the server keeps only that code's SHA-256 in the guest's entry,
--   with a name drawn from fixed lists ("Brave Otter", features/battle/guestNames.ts) and a random avatar.
--   No Supabase account is made, so nothing needs turning on in the dashboard and nothing is left once the
--   battle is deleted. At most 60 players a battle;
-- - results carry each player's avatar: an account's own (as on the leaderboard), a guest's drawn one.

-- An entry is a player's account or a guest's code, never both.
alter table public.battle_entries
  add column if not exists guest_name text check (guest_name is null or char_length(guest_name) <= 40),
  add column if not exists guest_avatar text check (guest_avatar is null or guest_avatar ~ '^[a-z0-9-]{1,40}$'),
  add column if not exists guest_color text check (guest_color is null or guest_color ~ '^[a-z0-9-]{1,40}$'),
  add column if not exists guest_token_hash text check (guest_token_hash is null or guest_token_hash ~ '^[0-9a-f]{64}$'),
  add column if not exists id uuid not null default gen_random_uuid();

alter table public.battle_entries drop constraint if exists battle_entries_pkey;
alter table public.battle_entries add primary key (id);
alter table public.battle_entries alter column player drop not null;
alter table public.battle_entries drop constraint if exists battle_entries_one_player;
alter table public.battle_entries add constraint battle_entries_one_player
  check ((player is null) <> (guest_token_hash is null));

create unique index if not exists battle_entries_account_idx
  on public.battle_entries (battle_id, player) where player is not null;
create unique index if not exists battle_entries_guest_idx
  on public.battle_entries (battle_id, guest_token_hash) where guest_token_hash is not null;

create or replace function public.battle_finish_deadline(p_closes_at timestamptz)
returns timestamptz
language sql
immutable
as $$
  select p_closes_at + interval '5 minutes'
$$;

create or replace function public.battle_player_deadline(p_joined_at timestamptz)
returns timestamptz
language sql
immutable
as $$
  select p_joined_at + interval '5 minutes'
$$;

-- What the server keeps of a guest's code; null when the code is not one the app makes.
create or replace function public.battle_guest_hash(p_guest_token text)
returns text
language sql
immutable
as $$
  select case
    when coalesce(p_guest_token, '') ~ '^[A-Za-z0-9_-]{32,128}$'
      then encode(sha256(convert_to(p_guest_token, 'UTF8')), 'hex')
  end
$$;

-- The same words as features/battle/guestNames.ts.
create or replace function public.battle_guest_name_ok(p_name text)
returns boolean
language sql
immutable
as $$
  select coalesce(p_name, '') ~ '^[A-Z][a-z]+ [A-Z][a-z]+$'
    and split_part(p_name, ' ', 1) = any (array[
      'Brave', 'Happy', 'Clever', 'Swift', 'Sunny', 'Lucky', 'Jolly', 'Mighty',
      'Gentle', 'Bright', 'Cosmic', 'Fluffy', 'Speedy', 'Calm', 'Bold', 'Witty',
      'Cheerful', 'Golden', 'Silver', 'Super', 'Magic', 'Tiny', 'Giant', 'Funky'
    ])
    and split_part(p_name, ' ', 2) = any (array[
      'Otter', 'Panda', 'Fox', 'Koala', 'Tiger', 'Penguin', 'Dolphin', 'Owl',
      'Rabbit', 'Falcon', 'Turtle', 'Lion', 'Zebra', 'Hedgehog', 'Squirrel', 'Parrot',
      'Whale', 'Wolf', 'Bear', 'Llama', 'Octopus', 'Badger', 'Beaver', 'Eagle'
    ])
$$;

-- Starting a battle needs an account.
create or replace function public.create_battle(p_lesson_title text, p_words jsonb, p_pairs_per_set integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  clean_words jsonb;
  new_code text;
  new_battle public.battles;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if me is null then
    raise exception 'battle_sign_in';
  end if;
  if public.battle_player_is_banned() then
    raise exception 'battle_banned';
  end if;
  if (select count(*) from public.battles where created_by = me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'battle_too_many';
  end if;

  -- Only the two texts of each word, trimmed and kept short.
  select coalesce(jsonb_agg(jsonb_build_object(
      'english', left(btrim(w ->> 'english'), 120),
      'french', left(btrim(w ->> 'french'), 120)
    )), '[]'::jsonb)
  into clean_words
  from jsonb_array_elements(case when jsonb_typeof(p_words) = 'array' then p_words else '[]'::jsonb end) as w
  where coalesce(btrim(w ->> 'english'), '') <> '' and coalesce(btrim(w ->> 'french'), '') <> '';

  if jsonb_array_length(clean_words) < 2 then
    raise exception 'battle_no_words';
  end if;
  if jsonb_array_length(clean_words) > 60 then
    select jsonb_agg(value) into clean_words
    from (select value from jsonb_array_elements(clean_words) with ordinality as t(value, n) where n <= 60) as kept;
  end if;

  -- Tidy up while here: finished battles, with their entries (guests included).
  delete from public.battles where public.battle_finish_deadline(closes_at) < now() - interval '1 hour';

  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1), '')
    into new_code
    from generate_series(1, 5);
    begin
      insert into public.battles (code, created_by, lesson_title, words, seed, pairs_per_set, closes_at)
      values (
        new_code,
        me,
        left(coalesce(nullif(btrim(p_lesson_title), ''), 'Battle'), 80),
        clean_words,
        floor(random() * 2147483647)::integer,
        least(8, greatest(3, coalesce(p_pairs_per_set, 5))),
        now() + interval '5 minutes'
      )
      returning * into new_battle;
      exit;
    exception when unique_violation then
      -- Another battle has this code: draw again.
    end;
  end loop;

  return jsonb_build_object('code', new_battle.code, 'closesAt', new_battle.closes_at, 'now', now());
end;
$$;

-- The caller's entry in a battle: by account when signed in, else by the guest's code. Raises battle_sign_in
-- when the caller is neither.
create or replace function public.battle_my_entry(p_battle_id uuid, p_guest_token text)
returns public.battle_entries
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  token_hash text := public.battle_guest_hash(p_guest_token);
  entry public.battle_entries;
begin
  if me is not null then
    select * into entry from public.battle_entries where battle_id = p_battle_id and player = me;
  elsif token_hash is not null then
    select * into entry from public.battle_entries where battle_id = p_battle_id and guest_token_hash = token_hash;
  else
    raise exception 'battle_sign_in';
  end if;
  return entry;
end;
$$;

-- One try each: a finished player cannot play again, and an unfinished one gets the same game back while
-- their 5 minutes run. An account plays under its own name; a guest gives its code and the name and avatar
-- the app drew.
drop function if exists public.join_battle(text);
drop function if exists public.join_battle(text, text);
drop function if exists public.join_battle(text, text, text, text);

create or replace function public.join_battle(
  p_code text,
  p_guest_name text default null,
  p_guest_avatar text default null,
  p_guest_color text default null,
  p_guest_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  token_hash text := case when auth.uid() is null then public.battle_guest_hash(p_guest_token) end;
  the_battle public.battles;
  entry public.battle_entries;
begin
  if me is null and token_hash is null then
    raise exception 'battle_sign_in';
  end if;
  if me is not null and public.battle_player_is_banned() then
    raise exception 'battle_banned';
  end if;

  select * into the_battle from public.battles where code = upper(btrim(coalesce(p_code, '')));
  if the_battle.id is null then
    raise exception 'battle_not_found';
  end if;

  entry := public.battle_my_entry(the_battle.id, p_guest_token);
  if entry.id is not null then
    if entry.finished_at is not null or now() > public.battle_player_deadline(entry.joined_at) then
      raise exception 'battle_already_played';
    end if;
  else
    if now() > the_battle.closes_at then
      raise exception 'battle_closed';
    end if;
    if (select count(*) from public.battle_entries where battle_id = the_battle.id) >= 60 then
      raise exception 'battle_full';
    end if;
    if me is null then
      if not public.battle_guest_name_ok(p_guest_name) then
        raise exception 'battle_guest_name';
      end if;
      if exists (select 1 from public.battle_entries where battle_id = the_battle.id and guest_name = p_guest_name) then
        raise exception 'battle_name_taken';
      end if;
    end if;
    -- Two taps at once both land here: the second one finds the first one's entry.
    -- An avatar id the app does not know just shows its default picture.
    begin
      insert into public.battle_entries (battle_id, player, guest_token_hash, guest_name, guest_avatar, guest_color)
      values (
        the_battle.id,
        me,
        token_hash,
        case when me is null then p_guest_name end,
        case when me is null and coalesce(p_guest_avatar, '') ~ '^[a-z0-9-]{1,40}$' then p_guest_avatar end,
        case when me is null and coalesce(p_guest_color, '') ~ '^[a-z0-9-]{1,40}$' then p_guest_color end
      );
    exception when unique_violation then
      null;
    end;
    entry := public.battle_my_entry(the_battle.id, p_guest_token);
  end if;

  return jsonb_build_object(
    'code', the_battle.code,
    'lessonTitle', the_battle.lesson_title,
    'words', the_battle.words,
    'seed', the_battle.seed,
    'pairsPerSet', the_battle.pairs_per_set,
    'closesAt', the_battle.closes_at,
    'finishBy', public.battle_player_deadline(entry.joined_at),
    'guestName', entry.guest_name,
    'guestAvatar', entry.guest_avatar,
    'guestColor', entry.guest_color,
    'now', now()
  );
end;
$$;

-- The app sends its time and wrong matches. The time cannot be more than 10 seconds shorter than the server
-- saw since joining (loading the board), nor longer than that, nor faster than 0.3 seconds a pair.
drop function if exists public.finish_battle(text, integer, integer);

create or replace function public.finish_battle(
  p_code text,
  p_time_ms integer,
  p_mistakes integer,
  p_guest_token text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  the_battle public.battles;
  entry public.battle_entries;
  since_join_ms integer;
  pair_count integer;
  clean_time integer;
begin
  select * into the_battle from public.battles where code = upper(btrim(coalesce(p_code, '')));
  if the_battle.id is null then
    raise exception 'battle_not_found';
  end if;
  entry := public.battle_my_entry(the_battle.id, p_guest_token);
  if entry.id is null then
    raise exception 'battle_not_joined';
  end if;
  if entry.finished_at is not null then
    raise exception 'battle_already_played';
  end if;
  if now() > public.battle_player_deadline(entry.joined_at) then
    raise exception 'battle_closed';
  end if;

  since_join_ms := floor(extract(epoch from now() - entry.joined_at) * 1000)::integer;
  pair_count := jsonb_array_length(the_battle.words);
  clean_time := least(greatest(coalesce(p_time_ms, 0), since_join_ms - 10000, pair_count * 300), since_join_ms);

  update public.battle_entries
  set finished_at = now(),
      time_ms = greatest(0, clean_time),
      mistakes = least(999, greatest(0, coalesce(p_mistakes, 0)))
  where id = entry.id;
end;
$$;

-- Everyone who joined, ranked. Only players of the battle (and its creator) can see it.
drop function if exists public.battle_results(text);

create or replace function public.battle_results(p_code text, p_guest_token text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  the_battle public.battles;
  mine public.battle_entries;
begin
  select * into the_battle from public.battles where code = upper(btrim(coalesce(p_code, '')));
  if the_battle.id is null then
    raise exception 'battle_not_found';
  end if;
  mine := public.battle_my_entry(the_battle.id, p_guest_token);
  if mine.id is null and the_battle.created_by is distinct from me then
    raise exception 'battle_not_joined';
  end if;

  return jsonb_build_object(
    'code', the_battle.code,
    'lessonTitle', the_battle.lesson_title,
    'pairCount', jsonb_array_length(the_battle.words),
    'closesAt', the_battle.closes_at,
    'finishBy', public.battle_finish_deadline(the_battle.closes_at),
    'now', now(),
    'isCreator', the_battle.created_by = me,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
          'name', coalesce(e.guest_name, nullif(p.display_name, ''), p.username, 'Teacher'),
          'isGuest', e.player is null,
          'avatarId', case when e.player is null then e.guest_avatar else (
            select i.value->>'accountAvatarId' from public.student_progress_items i
            where i.user_id = e.player and i.type = 'achievement' and i.item_key = 'account_preferences'
          ) end,
          'colorId', case when e.player is null then e.guest_color else (
            select i.value->>'accountAvatarColorId' from public.student_progress_items i
            where i.user_id = e.player and i.type = 'achievement' and i.item_key = 'account_preferences'
          ) end,
          'isMe', coalesce(e.id = mine.id, false),
          'finished', e.finished_at is not null,
          'timeMs', e.time_ms,
          'mistakes', e.mistakes,
          'scoreMs', case when e.finished_at is null then null else e.time_ms + e.mistakes * 5000 end
        ) order by (e.finished_at is null), e.time_ms + e.mistakes * 5000, e.finished_at, e.joined_at)
      from public.battle_entries e
      left join public.student_profiles p on p.id = e.player
      where e.battle_id = the_battle.id
        and (p.id is null or not public.student_profile_is_banned(p.username, p.display_name))
    ), '[]'::jsonb)
  );
end;
$$;

-- Guests call these without an account, with the app's public key.
revoke all on function public.battle_my_entry(uuid, text) from public, anon, authenticated;
revoke all on function public.join_battle(text, text, text, text, text) from public;
revoke all on function public.finish_battle(text, integer, integer, text) from public;
revoke all on function public.battle_results(text, text) from public;
grant execute on function public.join_battle(text, text, text, text, text) to anon, authenticated;
grant execute on function public.finish_battle(text, integer, integer, text) to anon, authenticated;
grant execute on function public.battle_results(text, text) to anon, authenticated;
