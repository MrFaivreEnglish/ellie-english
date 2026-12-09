-- More name rules: words (also listed in Studio, where they can be removed), more emojis (weapons, drugs, swastikas,
-- poo, swearing) and numbers shown on their own (67 meme, 69, neo-Nazi 88 and 1488) or drawings like 8==D.
-- Emojis and numbers are fixed here and mirrored by features/account/nameFilter.ts (kept in step by
-- __tests__/nameFilter.test.ts). A student whose saved name breaks a rule is banned like any blocked name.

insert into public.student_name_rules (word, kind) values
  ('attarde', 'part'), ('bamboula', 'part'), ('bandeur', 'part'), ('bdh', 'part'), ('beaner', 'part'), ('bellend', 'part'),
  ('benladen', 'part'), ('beurette', 'part'), ('caca', 'part'), ('chink', 'part'), ('chintok', 'part'), ('faivre', 'part'),
  ('fellation', 'part'), ('fiotte', 'part'), ('fuhrer', 'part'), ('gogol', 'part'), ('insta', 'part'), ('kaka', 'part'),
  ('killyourself', 'part'), ('lopette', 'part'), ('masturb', 'part'), ('moderat', 'part'), ('mongol', 'part'),
  ('nibard', 'part'), ('nichon', 'part'), ('nudes', 'part'), ('orgasm', 'part'), ('pipi', 'part'), ('saleblanc', 'part'),
  ('salearabe', 'part'), ('salechinois', 'part'), ('salejuif', 'part'), ('salenoir', 'part'), ('salerebeu', 'part'),
  ('salopard', 'part'), ('siegheil', 'part'), ('sixsept', 'part'), ('sixseven', 'part'), ('skank', 'part'),
  ('snapchat', 'part'), ('sodom', 'part'), ('spastic', 'part'), ('suicide', 'part'), ('tantouze', 'part'),
  ('tarlouze', 'part'), ('teacher', 'part'), ('terrorist', 'part'), ('tiktok', 'part'), ('tosser', 'part'),
  ('tranny', 'part'), ('triso', 'part'), ('trouduc', 'part'), ('wetback', 'part'),
  ('admin', 'exact'), ('baise', 'exact'), ('chienne', 'exact'), ('coon', 'exact'), ('dyke', 'exact'), ('fap', 'exact'),
  ('gook', 'exact'), ('hoe', 'exact'), ('kike', 'exact'), ('knob', 'exact'), ('mme', 'exact'), ('mr', 'exact'),
  ('mrs', 'exact'), ('owner', 'exact'), ('paki', 'exact'), ('prof', 'exact'), ('puceau', 'exact'), ('pucelle', 'exact'),
  ('spaz', 'exact'), ('suce', 'exact'), ('thot', 'exact'),
  ('mrsfaivre', 'allow')
on conflict (word) do nothing;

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
  emoji text := substring(coalesce(p_name, '') from '[\U0000534D\U00005350\U0001F32D-\U0001F32E\U0001F346\U0001F348\U0001F34C\U0001F351-\U0001F352\U0001F3E9\U0001F412\U0001F435\U0001F444-\U0001F445\U0001F459\U0001F489-\U0001F48A\U0001F48B\U0001F4A3\U0001F4A6\U0001F4A9\U0001F51E\U0001F52A-\U0001F52B\U0001F595\U0001F608\U0001F60F\U0001F648-\U0001F64A\U0001F6AC\U0001F924\U0001F92C\U0001F952\U0001F95C\U0001F965\U0001F975\U0001F98D\U0001F9A7\U0001FAE6]');
  digit_group text;
  digits text;
  hit text;
begin
  if emoji is not null then
    return emoji;
  end if;

  -- Digits split by spaces, dots, dashes or keycap marks count as one number ("6-7"); "2008" stays fine.
  for digit_group in
    select m[1] from regexp_matches(coalesce(p_name, ''), '([0-9]+(?:[ ._️⃣-]+[0-9]+)*)', 'g') as m
  loop
    digits := regexp_replace(digit_group, '[^0-9]', '', 'g');
    if digits = any(array['67', '69', '88', '1488']) then
      return digits;
    end if;
  end loop;

  if coalesce(p_name, '') ~* '8=+d' then
    return '8=D';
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
