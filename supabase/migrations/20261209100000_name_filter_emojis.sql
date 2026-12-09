-- Emojis a student's name cannot contain: sexual emojis, the middle finger, and monkeys (used as racist insults).
-- Flags are fine. Studio's word list only holds letters, so this set is fixed here and mirrors
-- BLOCKED_NAME_EMOJI_RANGES in features/account/nameFilter.ts (kept in step by __tests__/nameFilter.test.ts).
-- A student whose saved name has one is banned like any blocked name (20261202120000_ban_blocked_names.sql).
-- The function returns the emoji itself, so Studio's name check shows what was found.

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
  emoji text := substring(coalesce(p_name, '') from '[\U0001F32D-\U0001F32E\U0001F346\U0001F348\U0001F34C\U0001F351-\U0001F352\U0001F3E9\U0001F412\U0001F435\U0001F444-\U0001F445\U0001F459\U0001F48B\U0001F4A6\U0001F51E\U0001F595\U0001F608\U0001F60F\U0001F648-\U0001F64A\U0001F924\U0001F952\U0001F95C\U0001F965\U0001F975\U0001F98D\U0001F9A7\U0001FAE6]');
  hit text;
begin
  if emoji is not null then
    return emoji;
  end if;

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

revoke all on function public.student_name_blocked_by(text) from public, anon, authenticated;
grant execute on function public.student_name_blocked_by(text) to service_role;
