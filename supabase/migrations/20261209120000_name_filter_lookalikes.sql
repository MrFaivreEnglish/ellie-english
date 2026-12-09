-- Names are now also read through tricks that hide a blocked word: fancy fonts and full-width letters
-- (turned into plain letters by NFKC), invisible characters slipped between letters, and Cyrillic or Greek letters
-- that look like Latin ones. Mirrors foldNameForCheck in features/account/nameFilter.ts (kept in step by
-- __tests__/nameFilter.test.ts).

create or replace function public.fold_student_name(p_name text)
returns text
language sql
immutable
as $$
  select translate(
    lower(replace(replace(replace(replace(
      translate(
        regexp_replace(
          normalize(coalesce(p_name, ''), NFKC),
          '[­͏؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁤⁦-⁯ㅤ﻿ﾠ]',
          '',
          'g'
        ),
        'АВЕКМНОРСТУХЅІЈавгеёкмнопрстухьіїјѕһԁӏԛԝΑΒΕΖΗΙΚΜΝΟΡΤΥΧαβγεηικμνορτυχωıɑɡ',
        'abekmhopctyxsijabreekmhonpctyxbiijshdlqwabezhikmnoptyxabyenikuvoptuxwiag'
      ),
      'œ', 'oe'), 'Œ', 'oe'), 'æ', 'ae'), 'Æ', 'ae')),
    'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ0@1!|3457$',
    'aaaaaaceeeeiiiinooooouuuuyyooiiieasts'
  )
$$;
