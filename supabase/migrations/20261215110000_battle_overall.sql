create or replace function public.battle_place_points(p_place integer)
returns integer
language sql
immutable
as $$
  select case
    when p_place = 1 then 15
    when p_place = 2 then 12
    when p_place = 3 then 10
    when p_place between 4 and 12 then 13 - p_place
    else 1
  end
$$;

create or replace function public.battle_tidy_up()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.battles b
  where not exists (
    select 1 from public.battles r
    where r.room_code = b.room_code
      and public.battle_finish_deadline(r.closes_at) >= now() - interval '1 hour'
  )
$$;

create or replace function public.ellie_nightly_tidy_up()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.app_error_reports where created_at < now() - interval '30 days';
  perform public.battle_tidy_up();
end;
$$;

create or replace function public.create_battle(
  p_lesson_title text,
  p_words jsonb,
  p_pairs_per_set integer,
  p_game text default 'matching',
  p_exercises jsonb default null,
  p_room_code text default null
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
      insert into public.battles (code, room_code, round, created_by, lesson_title, game, words, exercises, seed, pairs_per_set, closes_at)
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
        now() + interval '5 minutes'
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
    'now', now()
  );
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
  next_round public.battles;
  mine public.battle_entries;
  my_key text;
  overall jsonb;
begin
  select * into the_battle from public.battles where code = upper(btrim(coalesce(p_code, '')));
  if the_battle.id is null then
    raise exception 'battle_not_found';
  end if;
  mine := public.battle_my_entry(the_battle.id, p_guest_token);
  if mine.id is null and the_battle.created_by is distinct from me then
    raise exception 'battle_not_joined';
  end if;

  select * into next_round from public.battles
  where room_code = the_battle.room_code and round > the_battle.round
  order by round desc
  limit 1;

  my_key := coalesce(mine.player::text, mine.guest_token_hash, me::text);

  if the_battle.round > 1 then
    with placed as (
      select
        coalesce(e.player::text, e.guest_token_hash) as who,
        e.player, e.guest_name, e.guest_avatar, e.guest_color, e.finished_at,
        b.round as game_round,
        rank() over (
          partition by e.battle_id
          order by (e.finished_at is null), e.time_ms + e.mistakes * 5000, e.finished_at
        )::integer as place
      from public.battle_entries e
      join public.battles b on b.id = e.battle_id
      left join public.student_profiles p on p.id = e.player
      where b.room_code = the_battle.room_code
        and b.round <= the_battle.round
        and (p.id is null or not public.student_profile_is_banned(p.username, p.display_name))
    ),
    scored as (
      select *, case when finished_at is null then 0 else public.battle_place_points(place) end as points
      from placed
    ),
    totals as (
      select
        who,
        sum(points)::integer as total,
        coalesce(sum(points) filter (where game_round = the_battle.round), 0)::integer as last_points,
        count(*) filter (where finished_at is not null)::integer as games,
        count(*) filter (where finished_at is not null and place = 1)::integer as wins,
        (array_agg(player order by game_round desc))[1] as player,
        (array_agg(guest_name order by game_round desc))[1] as guest_name,
        (array_agg(guest_avatar order by game_round desc))[1] as guest_avatar,
        (array_agg(guest_color order by game_round desc))[1] as guest_color
      from scored
      group by who
    )
    select coalesce(jsonb_agg(jsonb_build_object(
        'name', coalesce(t.guest_name, nullif(p.display_name, ''), p.username, 'Teacher'),
        'isGuest', t.player is null,
        'avatarId', case when t.player is null then t.guest_avatar else (
          select i.value->>'accountAvatarId' from public.student_progress_items i
          where i.user_id = t.player and i.type = 'achievement' and i.item_key = 'account_preferences'
        ) end,
        'colorId', case when t.player is null then t.guest_color else (
          select i.value->>'accountAvatarColorId' from public.student_progress_items i
          where i.user_id = t.player and i.type = 'achievement' and i.item_key = 'account_preferences'
        ) end,
        'isMe', t.who = my_key,
        'points', t.total,
        'lastPoints', t.last_points,
        'games', t.games,
        'wins', t.wins
      ) order by t.total desc, t.wins desc, t.last_points desc), '[]'::jsonb)
    into overall
    from totals t
    left join public.student_profiles p on p.id = t.player;
  end if;

  return jsonb_build_object(
    'overall', overall,
    'code', the_battle.code,
    'roomCode', the_battle.room_code,
    'round', the_battle.round,
    'lessonTitle', the_battle.lesson_title,
    'game', the_battle.game,
    'pairCount', public.battle_item_count(the_battle),
    'closesAt', the_battle.closes_at,
    'finishBy', public.battle_finish_deadline(the_battle.closes_at),
    'now', now(),
    'isCreator', the_battle.created_by = me,
    'next', case when next_round.id is null then null else jsonb_build_object(
      'code', next_round.code,
      'round', next_round.round,
      'game', next_round.game,
      'lessonTitle', next_round.lesson_title,
      'closesAt', next_round.closes_at
    ) end,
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
          'left', e.left_at is not null,
          'timeMs', e.time_ms,
          'mistakes', e.mistakes,
          'scoreMs', case when e.finished_at is null then null else e.time_ms + e.mistakes * 5000 end
        ) order by (e.finished_at is null), (e.left_at is not null), e.time_ms + e.mistakes * 5000, e.finished_at, e.joined_at)
      from public.battle_entries e
      left join public.student_profiles p on p.id = e.player
      where e.battle_id = the_battle.id
        and (p.id is null or not public.student_profile_is_banned(p.username, p.display_name))
    ), '[]'::jsonb)
  );
end;
$$;


revoke all on function public.battle_tidy_up() from public, anon, authenticated;
revoke all on function public.ellie_nightly_tidy_up() from public, anon, authenticated;
