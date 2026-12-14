alter table public.battles add column if not exists started_at timestamptz;

update public.battles set started_at = created_at where started_at is null;

create or replace function public.battle_entry_start(p_joined_at timestamptz, p_started_at timestamptz)
returns timestamptz
language sql
immutable
as $$
  select case when p_started_at is null then null else greatest(p_joined_at, p_started_at) end
$$;

drop function if exists public.create_battle(text, jsonb, integer, text, jsonb, text);

create or replace function public.create_battle(
  p_lesson_title text,
  p_words jsonb,
  p_pairs_per_set integer,
  p_game text default 'matching',
  p_exercises jsonb default null,
  p_room_code text default null,
  p_lobby boolean default false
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
  the_room text := nullif(upper(btrim(coalesce(p_room_code, ''))), '');
  with_lobby boolean := coalesce(p_lobby, false);
  last_round public.battles;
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

  if the_room is not null then
    select * into last_round from public.battles where room_code = the_room order by round desc limit 1;
    if last_round.id is null then
      raise exception 'battle_not_found';
    end if;
    if last_round.created_by is distinct from me then
      raise exception 'battle_not_host';
    end if;
    if (select count(*) from public.battles where created_by = me and round > 1 and created_at > now() - interval '1 hour') >= 30 then
      raise exception 'battle_too_many';
    end if;
  elsif (select count(*) from public.battles where created_by = me and round = 1 and created_at > now() - interval '1 hour') >= 10 then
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

  perform public.battle_tidy_up();

  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1), '')
    into new_code
    from generate_series(1, 5);
    continue when exists (select 1 from public.battles where room_code = new_code);
    begin
      insert into public.battles (code, room_code, round, created_by, lesson_title, game, words, exercises, seed, pairs_per_set, closes_at, started_at)
      values (
        new_code,
        coalesce(the_room, new_code),
        coalesce(last_round.round, 0) + 1,
        me,
        left(coalesce(nullif(btrim(p_lesson_title), ''), 'Battle'), 80),
        the_game,
        clean_words,
        clean_exercises,
        floor(random() * 2147483647)::integer,
        least(8, greatest(3, coalesce(p_pairs_per_set, 5))),
        now() + case when with_lobby then interval '15 minutes' else interval '5 minutes' end,
        case when with_lobby then null else now() end
      )
      returning * into new_battle;
      exit;
    exception when unique_violation then
      if the_room is not null and exists (
        select 1 from public.battles where room_code = the_room and round = coalesce(last_round.round, 0) + 1
      ) then
        raise exception 'battle_next_exists';
      end if;
    end;
  end loop;

  return jsonb_build_object(
    'code', new_battle.code,
    'roomCode', new_battle.room_code,
    'round', new_battle.round,
    'closesAt', new_battle.closes_at,
    'startedAt', new_battle.started_at,
    'now', now()
  );
end;
$$;

create or replace function public.start_battle(p_code text)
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
  select * into the_battle from public.battles where code = upper(btrim(coalesce(p_code, '')));
  if the_battle.id is null then
    raise exception 'battle_not_found';
  end if;
  if the_battle.created_by is distinct from me then
    raise exception 'battle_not_host';
  end if;
  if the_battle.started_at is null then
    if now() > the_battle.closes_at then
      raise exception 'battle_closed';
    end if;
    update public.battles
    set started_at = now() + interval '5 seconds',
        closes_at = now() + interval '5 seconds' + interval '3 minutes'
    where id = the_battle.id
    returning * into the_battle;
  end if;
  return jsonb_build_object(
    'code', the_battle.code,
    'startedAt', the_battle.started_at,
    'closesAt', the_battle.closes_at,
    'now', now()
  );
end;
$$;

create or replace function public.battle_lobby(p_code text, p_guest_token text default null)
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
    'startedAt', the_battle.started_at,
    'closesAt', the_battle.closes_at,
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
          'isMe', coalesce(e.id = mine.id, false)
        ) order by e.joined_at)
      from public.battle_entries e
      left join public.student_profiles p on p.id = e.player
      where e.battle_id = the_battle.id
        and e.left_at is null
        and (p.id is null or not public.student_profile_is_banned(p.username, p.display_name))
    ), '[]'::jsonb)
  );
end;
$$;

drop function if exists public.join_battle(text, text, text, text, text);

create or replace function public.join_battle(
  p_code text,
  p_guest_name text default null,
  p_guest_avatar text default null,
  p_guest_color text default null,
  p_guest_token text default null,
  p_lobby_ok boolean default false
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
  entry_start timestamptz;
begin
  if me is null and token_hash is null then
    raise exception 'battle_sign_in';
  end if;
  if me is not null and public.battle_player_is_banned() then
    raise exception 'battle_banned';
  end if;

  the_battle := public.battle_by_code(p_code);
  if the_battle.id is null then
    raise exception 'battle_not_found';
  end if;
  if (the_battle.started_at is null or the_battle.started_at > now()) and not coalesce(p_lobby_ok, false) then
    raise exception 'battle_unknown_game';
  end if;

  entry := public.battle_my_entry(the_battle.id, p_guest_token);
  if entry.id is not null then
    if entry.left_at is not null then
      raise exception 'battle_left';
    end if;
    entry_start := public.battle_entry_start(entry.joined_at, the_battle.started_at);
    if entry.finished_at is not null or (entry_start is not null and now() > public.battle_player_deadline(entry_start)) then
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
    entry_start := public.battle_entry_start(entry.joined_at, the_battle.started_at);
  end if;

  return jsonb_build_object(
    'code', the_battle.code,
    'roomCode', the_battle.room_code,
    'round', the_battle.round,
    'lessonTitle', the_battle.lesson_title,
    'game', the_battle.game,
    'words', the_battle.words,
    'exercises', coalesce(the_battle.exercises, '[]'::jsonb),
    'seed', the_battle.seed,
    'pairsPerSet', the_battle.pairs_per_set,
    'closesAt', the_battle.closes_at,
    'startedAt', the_battle.started_at,
    'finishBy', case when entry_start is null then null else public.battle_player_deadline(entry_start) end,
    'guestName', entry.guest_name,
    'guestAvatar', entry.guest_avatar,
    'guestColor', entry.guest_color,
    'now', now()
  );
end;
$$;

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
  entry_start timestamptz;
  since_start_ms integer;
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
  if entry.left_at is not null then
    raise exception 'battle_left';
  end if;
  if entry.finished_at is not null then
    raise exception 'battle_already_played';
  end if;
  entry_start := public.battle_entry_start(entry.joined_at, the_battle.started_at);
  if entry_start is null or now() < entry_start then
    raise exception 'battle_not_started';
  end if;
  if now() > public.battle_player_deadline(entry_start) then
    raise exception 'battle_closed';
  end if;

  since_start_ms := floor(extract(epoch from now() - entry_start) * 1000)::integer;
  pair_count := public.battle_item_count(the_battle);
  clean_time := least(
    greatest(coalesce(p_time_ms, 0), since_start_ms - 10000, pair_count * case when the_battle.game = 'matching' then 300 else 1000 end),
    since_start_ms
  );

  update public.battle_entries
  set finished_at = now(),
      time_ms = greatest(0, clean_time),
      mistakes = least(999, greatest(0, coalesce(p_mistakes, 0)))
  where id = entry.id;
end;
$$;

create or replace function public.leave_battle(p_code text, p_guest_token text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  the_battle public.battles;
  entry public.battle_entries;
begin
  select * into the_battle from public.battles where code = upper(btrim(coalesce(p_code, '')));
  if the_battle.id is null then
    raise exception 'battle_not_found';
  end if;
  entry := public.battle_my_entry(the_battle.id, p_guest_token);
  if entry.id is null then
    raise exception 'battle_not_joined';
  end if;
  if the_battle.started_at is null or now() < the_battle.started_at then
    delete from public.battle_entries where id = entry.id and finished_at is null;
    return;
  end if;
  update public.battle_entries
  set left_at = now()
  where id = entry.id and finished_at is null and left_at is null;
end;
$$;

revoke all on function public.battle_entry_start(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.create_battle(text, jsonb, integer, text, jsonb, text, boolean) from public, anon;
grant execute on function public.create_battle(text, jsonb, integer, text, jsonb, text, boolean) to authenticated;
revoke all on function public.start_battle(text) from public, anon;
grant execute on function public.start_battle(text) to authenticated;
revoke all on function public.battle_lobby(text, text) from public;
grant execute on function public.battle_lobby(text, text) to anon, authenticated;
revoke all on function public.join_battle(text, text, text, text, text, boolean) from public;
grant execute on function public.join_battle(text, text, text, text, text, boolean) to anon, authenticated;
