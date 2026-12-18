-- A tournament is a set number of games on one code. The host marks its first game, so every player's
-- results can say "game 2 of 5" and show the champion after the last one.

alter table public.battles add column if not exists tournament_title text;
alter table public.battles add column if not exists tournament_games integer;

create or replace function public.battle_set_tournament(p_code text, p_title text, p_games integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.battles
  set tournament_title = left(coalesce(nullif(btrim(p_title), ''), 'Tournament'), 80),
      tournament_games = least(20, greatest(2, coalesce(p_games, 2)))
  where code = upper(btrim(coalesce(p_code, ''))) and round = 1 and created_by = auth.uid();
  if not found then
    raise exception 'battle_not_host';
  end if;
end;
$$;

revoke all on function public.battle_set_tournament(text, text, integer) from public, anon;
grant execute on function public.battle_set_tournament(text, text, integer) to authenticated;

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
  first_round public.battles;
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

  select * into first_round from public.battles where room_code = the_battle.room_code and round = 1;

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
    'tournament', case when first_round.tournament_games is null then null else jsonb_build_object(
      'title', first_round.tournament_title,
      'games', first_round.tournament_games
    ) end,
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
