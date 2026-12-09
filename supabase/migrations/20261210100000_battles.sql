-- Battles: a student or the teacher starts one from a vocabulary lesson and shares a 5-letter code. Everyone who
-- joins plays the same Matching boards (same words, same order, from the battle's seed). A battle is open for
-- 5 minutes; a game started in time can still be finished for 2 more minutes. One try each: joining is the try.
-- Ranking: time plus 5 seconds for each wrong match, lowest first.
--
-- The tables have no policies: the app only goes through the functions below, as a signed-in user.
-- Battles more than 3 days old are deleted whenever a new one is created.

create table if not exists public.battles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z2-9]{5}$'),
  created_by uuid not null references auth.users (id) on delete cascade,
  lesson_title text not null check (char_length(lesson_title) between 1 and 80),
  -- [{ "english": "...", "french": "..." }], the words as the creator had them.
  words jsonb not null check (jsonb_typeof(words) = 'array' and jsonb_array_length(words) between 2 and 60),
  seed integer not null,
  pairs_per_set integer not null check (pairs_per_set between 3 and 8),
  created_at timestamptz not null default now(),
  closes_at timestamptz not null
);

create index if not exists battles_created_by_idx on public.battles (created_by, created_at desc);

create table if not exists public.battle_entries (
  battle_id uuid not null references public.battles (id) on delete cascade,
  player uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  finished_at timestamptz,
  time_ms integer check (time_ms >= 0),
  mistakes integer check (mistakes between 0 and 999),
  primary key (battle_id, player)
);

alter table public.battles enable row level security;
alter table public.battle_entries enable row level security;

-- 5 minutes to join, 2 more to finish a game already started.
create or replace function public.battle_finish_deadline(p_closes_at timestamptz)
returns timestamptz
language sql
immutable
as $$
  select p_closes_at + interval '2 minutes'
$$;

create or replace function public.battle_player_is_banned()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.student_profiles p
    where p.id = auth.uid() and public.student_profile_is_banned(p.username, p.display_name)
  )
$$;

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
  if (select count(*) from public.battles where created_by = me and created_at > now() - interval '1 day') >= 30 then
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

  delete from public.battles where closes_at < now() - interval '3 days';

  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1), '')
    into new_code
    from generate_series(1, 5);
    exit when not exists (select 1 from public.battles where code = new_code);
  end loop;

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

  return jsonb_build_object('code', new_battle.code, 'closesAt', new_battle.closes_at, 'now', now());
end;
$$;

-- Joining is the one try: a player who joined before cannot play again.
create or replace function public.join_battle(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  the_battle public.battles;
begin
  if me is null then
    raise exception 'battle_sign_in';
  end if;
  if public.battle_player_is_banned() then
    raise exception 'battle_banned';
  end if;

  select * into the_battle from public.battles where code = upper(btrim(coalesce(p_code, '')));
  if the_battle.id is null then
    raise exception 'battle_not_found';
  end if;
  if exists (select 1 from public.battle_entries where battle_id = the_battle.id and player = me) then
    raise exception 'battle_already_played';
  end if;
  if now() > the_battle.closes_at then
    raise exception 'battle_closed';
  end if;

  insert into public.battle_entries (battle_id, player) values (the_battle.id, me);

  return jsonb_build_object(
    'code', the_battle.code,
    'lessonTitle', the_battle.lesson_title,
    'words', the_battle.words,
    'seed', the_battle.seed,
    'pairsPerSet', the_battle.pairs_per_set,
    'closesAt', the_battle.closes_at,
    'now', now()
  );
end;
$$;

-- The app sends its time and wrong matches. The time cannot be shorter than the server saw (less 30 seconds for
-- loading the board), nor longer than since joining, nor faster than 0.3 seconds a pair.
create or replace function public.finish_battle(p_code text, p_time_ms integer, p_mistakes integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  the_battle public.battles;
  entry public.battle_entries;
  since_join_ms integer;
  pair_count integer;
  clean_time integer;
begin
  if me is null then
    raise exception 'battle_sign_in';
  end if;

  select * into the_battle from public.battles where code = upper(btrim(coalesce(p_code, '')));
  if the_battle.id is null then
    raise exception 'battle_not_found';
  end if;
  select * into entry from public.battle_entries where battle_id = the_battle.id and player = me;
  if entry.battle_id is null then
    raise exception 'battle_not_joined';
  end if;
  if entry.finished_at is not null then
    raise exception 'battle_already_played';
  end if;
  if now() > public.battle_finish_deadline(the_battle.closes_at) then
    raise exception 'battle_closed';
  end if;

  since_join_ms := floor(extract(epoch from now() - entry.joined_at) * 1000)::integer;
  pair_count := jsonb_array_length(the_battle.words);
  clean_time := least(greatest(coalesce(p_time_ms, 0), since_join_ms - 30000, pair_count * 300), since_join_ms);

  update public.battle_entries
  set finished_at = now(),
      time_ms = greatest(0, clean_time),
      mistakes = least(999, greatest(0, coalesce(p_mistakes, 0)))
  where battle_id = the_battle.id and player = me;
end;
$$;

-- Everyone who joined, ranked. Only players of the battle (and its creator) can see it.
create or replace function public.battle_results(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  the_battle public.battles;
begin
  if me is null then
    raise exception 'battle_sign_in';
  end if;

  select * into the_battle from public.battles where code = upper(btrim(coalesce(p_code, '')));
  if the_battle.id is null then
    raise exception 'battle_not_found';
  end if;
  if the_battle.created_by <> me and not exists (
    select 1 from public.battle_entries where battle_id = the_battle.id and player = me
  ) then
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
          'name', coalesce(nullif(p.display_name, ''), p.username, 'Teacher'),
          'isMe', e.player = me,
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

revoke all on function public.battle_player_is_banned() from public, anon;
revoke all on function public.create_battle(text, jsonb, integer) from public, anon;
revoke all on function public.join_battle(text) from public, anon;
revoke all on function public.finish_battle(text, integer, integer) from public, anon;
revoke all on function public.battle_results(text) from public, anon;
grant execute on function public.create_battle(text, jsonb, integer) to authenticated;
grant execute on function public.join_battle(text) to authenticated;
grant execute on function public.finish_battle(text, integer, integer) to authenticated;
grant execute on function public.battle_results(text) to authenticated;
