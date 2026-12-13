-- Battles on other games than Matching, with the same rules (5 minutes each, one try, time + 5 s per mistake):
-- - writing: type the English for each French word; the creator's phone picks up to 12 words of the topic;
-- - grammar: questions from a grammar lesson (multiple choice, fill in, reorder, translate); the creator's phone
--   picks up to 10, ready to play, and they are stored here so every player gets the same ones in the same order.
-- Both make a player answer again until right, so a wrong answer only adds its 5 seconds.

alter table public.battles
  add column if not exists game text not null default 'matching' check (game in ('matching', 'writing', 'grammar')),
  add column if not exists exercises jsonb check (exercises is null or jsonb_typeof(exercises) = 'array');

-- A grammar battle has questions instead of words.
alter table public.battles drop constraint if exists battles_words_check;
alter table public.battles add constraint battles_words_check check (
  jsonb_typeof(words) = 'array'
  and jsonb_array_length(words) <= 60
  and (game = 'grammar' or jsonb_array_length(words) >= 2)
  and (game <> 'grammar' or jsonb_array_length(coalesce(exercises, '[]'::jsonb)) between 2 and 10)
);

-- What a battle is played on: its words, or its grammar questions.
create or replace function public.battle_item_count(p_battle public.battles)
returns integer
language sql
immutable
as $$
  select case when p_battle.game = 'grammar'
    then jsonb_array_length(coalesce(p_battle.exercises, '[]'::jsonb))
    else jsonb_array_length(p_battle.words)
  end
$$;

-- A list of short texts, or null: at most p_max_items, each trimmed and at most p_max_length long.
create or replace function public.battle_text_list(p_value jsonb, p_max_items integer, p_max_length integer)
returns jsonb
language sql
immutable
as $$
  select case when jsonb_typeof(p_value) = 'array' then (
    select jsonb_agg(left(btrim(item #>> '{}'), p_max_length) order by n)
    from jsonb_array_elements(p_value) with ordinality as t(item, n)
    where n <= p_max_items and jsonb_typeof(item) = 'string' and btrim(item #>> '{}') <> ''
  ) end
$$;

-- Grammar questions as the app plays them (features/grammar/grammarExercises/GrammarExerciseUtils.ts), only
-- the fields it reads, kept short; at most 10.
create or replace function public.battle_clean_exercises(p_exercises jsonb)
returns jsonb
language sql
immutable
as $$
  select coalesce(jsonb_agg(clean order by n), '[]'::jsonb)
  from (
    select n, jsonb_strip_nulls(jsonb_build_object(
      'question', left(btrim(e ->> 'question'), 300),
      'answer', case when jsonb_typeof(e -> 'answer') = 'boolean' then e -> 'answer'
        else to_jsonb(left(btrim(e ->> 'answer'), 300)) end,
      'type', case when e ->> 'type' in ('choice', 'fill', 'reorder', 'translate') then e ->> 'type' end,
      'prompt', case when jsonb_typeof(e -> 'prompt') = 'string' then left(btrim(e ->> 'prompt'), 300) end,
      'options', public.battle_text_list(e -> 'options', 8, 150),
      'words', public.battle_text_list(e -> 'words', 30, 80),
      'wordBank', public.battle_text_list(e -> 'wordBank', 30, 80),
      'reorderWordBank', case when jsonb_typeof(e -> 'reorderWordBank') = 'array' then (
        select jsonb_agg(jsonb_build_object('id', left(w ->> 'id', 20), 'word', left(btrim(w ->> 'word'), 80)) order by m)
        from jsonb_array_elements(e -> 'reorderWordBank') with ordinality as r(w, m)
        where m <= 30 and coalesce(btrim(w ->> 'word'), '') <> ''
      ) end
    )) as clean
    from jsonb_array_elements(case when jsonb_typeof(p_exercises) = 'array' then p_exercises else '[]'::jsonb end)
      with ordinality as t(e, n)
    where coalesce(btrim(e ->> 'question'), '') <> ''
      and (jsonb_typeof(e -> 'answer') = 'boolean' or coalesce(btrim(e ->> 'answer'), '') <> '')
    order by n
    limit 10
  ) as kept
$$;

drop function if exists public.create_battle(text, jsonb, integer);

create or replace function public.create_battle(
  p_lesson_title text,
  p_words jsonb,
  p_pairs_per_set integer,
  p_game text default 'matching',
  p_exercises jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  clean_words jsonb := '[]'::jsonb;
  clean_exercises jsonb;
  the_game text := coalesce(p_game, 'matching');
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

  if the_game not in ('matching', 'writing', 'grammar') then
    raise exception 'battle_unknown_game';
  end if;

  if the_game = 'grammar' then
    clean_exercises := public.battle_clean_exercises(p_exercises);
    if jsonb_array_length(clean_exercises) < 2 then
      raise exception 'battle_no_exercises';
    end if;
  else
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
  end if;

  -- Tidy up while here: finished battles, with their entries (guests included).
  delete from public.battles where public.battle_finish_deadline(closes_at) < now() - interval '1 hour';

  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1), '')
    into new_code
    from generate_series(1, 5);
    begin
      insert into public.battles (code, created_by, lesson_title, game, words, exercises, seed, pairs_per_set, closes_at)
      values (
        new_code,
        me,
        left(coalesce(nullif(btrim(p_lesson_title), ''), 'Battle'), 80),
        the_game,
        clean_words,
        clean_exercises,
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


-- Players get the game and its questions.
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
    'game', the_battle.game,
    'words', the_battle.words,
    'exercises', coalesce(the_battle.exercises, '[]'::jsonb),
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


-- Typing an answer or a grammar question takes longer than a pair: at least a second each.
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
  pair_count := public.battle_item_count(the_battle);
  clean_time := least(
    greatest(coalesce(p_time_ms, 0), since_join_ms - 10000, pair_count * case when the_battle.game = 'matching' then 300 else 1000 end),
    since_join_ms
  );

  update public.battle_entries
  set finished_at = now(),
      time_ms = greatest(0, clean_time),
      mistakes = least(999, greatest(0, coalesce(p_mistakes, 0)))
  where id = entry.id;
end;
$$;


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
    'game', the_battle.game,
    'pairCount', public.battle_item_count(the_battle),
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


revoke all on function public.battle_item_count(public.battles) from public, anon, authenticated;
revoke all on function public.battle_clean_exercises(jsonb) from public, anon, authenticated;
revoke all on function public.battle_text_list(jsonb, integer, integer) from public, anon, authenticated;
revoke all on function public.create_battle(text, jsonb, integer, text, jsonb) from public, anon;
grant execute on function public.create_battle(text, jsonb, integer, text, jsonb) to authenticated;
