-- Leaving a battle mid-game ends the player's try: no score, the clock no longer matters, and the code cannot
-- start it again. The results show them as having left, after everyone still playing, and the battle no longer
-- waits for them.

alter table public.battle_entries add column if not exists left_at timestamptz;

-- The app calls this when a player confirms leaving. A finished player has nothing to leave.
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
  update public.battle_entries
  set left_at = now()
  where id = entry.id and finished_at is null and left_at is null;
end;
$$;

-- A player who left cannot come back.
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
    if entry.left_at is not null then
      raise exception 'battle_left';
    end if;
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


-- Nor send a result afterwards.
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
  if entry.left_at is not null then
    raise exception 'battle_left';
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


-- Players who left: "left", no score, listed last.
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


revoke all on function public.leave_battle(text, text) from public;
grant execute on function public.leave_battle(text, text) to anon, authenticated;
