import fs from 'fs';
import path from 'path';

import {
  ALLOWED_NAMES,
  BLOCKED_NAME_EMOJI_RANGES,
  BLOCKED_NAME_NUMBERS,
  BLOCKED_NAME_EXACT_WORDS,
  BLOCKED_NAME_PARTS,
  cleanNameRuleWord,
  findBlockedNameRule,
  foldNameForCheck,
  isNameBlocked,
  LOOKALIKE_LETTERS,
} from '../features/account/nameFilter';

const sql = fs
  .readFileSync(path.join(__dirname, '../supabase/migrations/20261202100000_student_name_filter.sql'), 'utf8')
  .replace(/\r\n/g, '\n');
// The latest version of public.fold_student_name.
const lookalikeSql = fs
  .readFileSync(path.join(__dirname, '../supabase/migrations/20261209120000_name_filter_lookalikes.sql'), 'utf8')
  .replace(/\r\n/g, '\n');
// The latest version of public.student_name_blocked_by, and the second batch of words.
const numbersSql = fs
  .readFileSync(path.join(__dirname, '../supabase/migrations/20261209110000_name_filter_numbers.sql'), 'utf8')
  .replace(/\r\n/g, '\n');

describe('name filter', () => {
  it.each(['fuck', 'FuUuCk_99', 'sh1t', '$alope', 'Connnard', 'ta.mère', 'nique', 'le nique', 'pd', 'Nazi', 'Nazim', 'boob', 'xxx'])('blocks %s', (name) => {
    expect(isNameBlocked(name)).toBe(true);
  });

  it.each(['alex', 'Maxime', 'Dominique', 'Véronique', 'Fiona', 'Constance', 'Bob', 'Maël', 'chloe_comet', 'organ', 'Biscotte', 'therapist'])('lets %s through', (name) => {
    expect(isNameBlocked(name)).toBe(false);
  });

  it('lets an allowed whole name through even with a blocked part inside', () => {
    const rules = [{ word: 'dick', kind: 'part' as const }, { word: 'dickson', kind: 'allow' as const }];
    expect(findBlockedNameRule('Dickson', rules)).toBeNull();
    expect(findBlockedNameRule('Dick', rules)?.word).toBe('dick');
  });

  it('stores rule words as plain letters', () => {
    expect(cleanNameRuleWord(' Enculé ')).toBe('encule');
    expect(cleanNameRuleWord('sh1t!')).toBe('shiti');
  });
});

describe('the Supabase name filter', () => {
  it('seeds exactly the built-in words', () => {
    const rows = [sql, numbersSql].flatMap((text) => {
      const seed = text.slice(text.indexOf('insert into public.student_name_rules'), text.indexOf('on conflict (word) do nothing'));
      return [...seed.matchAll(/\('([a-z]+)', '(part|exact|allow)'\)/g)].map((match) => `${match[2]}:${match[1]}`);
    }).sort();
    const expected = [
      ...BLOCKED_NAME_PARTS.map((word) => `part:${word}`),
      ...BLOCKED_NAME_EXACT_WORDS.map((word) => `exact:${word}`),
      ...ALLOWED_NAMES.map((word) => `allow:${word}`),
    ].sort();
    expect(rows).toEqual(expected);
  });

  it('folds look-alike characters the same way as the app', () => {
    const [, from, to] = lookalikeSql.match(/'(àá[^']*)',\n\s*'([^']*)'/) ?? [];
    expect(Array.from(from).length).toBe(Array.from(to).length);
    Array.from(from).forEach((char, index) => {
      expect(cleanNameRuleWord(char) || '?').toBe(Array.from(to)[index]);
    });
  });

  it('only squashes repeated letters for words that stay 4 letters long', () => {
    expect(sql).toMatch(/length\(regexp_replace\(r\.word, '\(\[a-z\]\)\\1\+', '\\1', 'g'\)\) >= 4/);
  });

  it('lets the owner rename any student, and checks only a name that changes', () => {
    expect(sql).toMatch(/if auth\.uid\(\) is null then\n\s*return new;/);
    expect(sql).toMatch(/new\.display_name is distinct from old\.display_name/);
  });
});

describe('banning a blocked name', () => {
  const ban = fs
    .readFileSync(path.join(__dirname, '../supabase/migrations/20261202120000_ban_blocked_names.sql'), 'utf8')
    .replace(/\r\n/g, '\n');

  it('leaves banned students off the live board and the closed weeks', () => {
    expect(ban).toMatch(/where not p\.hide_from_leaderboard\n\s*and not public\.student_profile_is_banned\(p\.username, p\.display_name\)/);
    expect(ban).toMatch(/where s\.xp > 0 and not p\.hide_from_leaderboard\n\s*and not public\.student_profile_is_banned/);
  });

  it('lets the app ask about the signed-in student only', () => {
    expect(ban).toMatch(/where p\.id = auth\.uid\(\)/);
    expect(ban).toMatch(/grant execute on function public\.current_student_is_banned\(\) to authenticated;/);
  });
});

describe('blocked emojis', () => {
  it.each([
    '🍆', 'Zoé🍑', '💦💦', '👅', '🫦', '😏', '🔞', '🖕', '🍌',
    '🐒', 'Hugo 🐵', '🙈', '🦍', 'Zyad ⚽🦧',
    '🔫', 'Tom 🔪', '💣', '💉', '💊', '🚬', '卐', '卍', '💩', 'Max 🤬',
  ])('blocks %s', (name) => {
    expect(isNameBlocked(name)).toBe(true);
  });

  it.each([
    'Léa 😀', 'Max ⭐', 'Inès 🦄', 'Noah ⚽', 'Jade 🐱', 'Lina ❤️',
    'Léa 🇫🇷', "Mila'🇺🇸🇬🇵", 'Elena🇺🇸', 'Tom 🏴󠁧󠁢󠁥󠁮󠁧󠁿', 'Sam🏳️‍🌈', '🏴‍☠️ Max', '🏁',
  ])('lets %s through', (name) => {
    expect(isNameBlocked(name)).toBe(false);
  });

  it('reports the emoji it found', () => {
    expect(findBlockedNameRule('Hugo 🐵')?.word).toBe('🐵');
  });

  it('blocks the same emojis in Supabase as in the app', () => {
    const set = numbersSql.match(/from '\[([^\]]+)\]'/)?.[1] ?? '';
    const serverRanges = [...set.matchAll(/\\U([0-9A-F]{8})(?:-\\U([0-9A-F]{8}))?/g)].map((match) => [
      parseInt(match[1], 16),
      parseInt(match[2] ?? match[1], 16),
    ]);
    expect(serverRanges).toEqual(BLOCKED_NAME_EMOJI_RANGES.map(([from, to]) => [from, to]));
  });

  it('keeps the word rules unchanged on the server', () => {
    const wordCheck = (text: string) => {
      const start = text.indexOf("  if compact = '' then");
      return text.slice(start, text.indexOf('$$;', start));
    };
    expect(wordCheck(numbersSql)).toBe(wordCheck(sql));
  });
});

describe('blocked numbers', () => {
  it.each(['67', 'Léo 67', 'Tom 6-7', 'six 6 7', '6️⃣7️⃣', 'Nina69', 'Max 88', 'x1488x', '8==D', 'Lo 8=d'])('blocks %s', (name) => {
    expect(isNameBlocked(name)).toBe(true);
  });

  it.each(['Léo 2008', 'Tom 1967', 'Nina 690', 'Max 188', 'Sam 7', 'Jade 06', 'Ali 8'])('lets %s through', (name) => {
    expect(isNameBlocked(name)).toBe(false);
  });

  it('reports the number it found', () => {
    expect(findBlockedNameRule('Tom 6-7')?.word).toBe('67');
  });

  it('blocks the same numbers in Supabase as in the app', () => {
    expect(numbersSql).toContain(`array[${BLOCKED_NAME_NUMBERS.map((number) => `'${number}'`).join(', ')}]`);
  });
});

describe('words added in December', () => {
  it.each(['MrFaivre', 'Mme Dupont', 'prof', 'Sale Noir', 'sixseven', 'Mongol', 'snapchat_lea', 'admin'])('blocks %s', (name) => {
    expect(isNameBlocked(name)).toBe(true);
  });

  it.each(['MrsFaivre💍', 'Badminton', 'Constance', 'Killian', 'Isis', 'Professeur Lin', 'Morgane'])('lets %s through', (name) => {
    expect(isNameBlocked(name)).toBe(false);
  });
});

describe('look-alike letters', () => {
  const zeroWidth = String.fromCharCode(0x200b);
  const hangulFiller = String.fromCharCode(0x3164);

  it.each([
    ['Cyrillic letters', 'fuсk'],
    ['Cyrillic capitals', 'SАLОPE'],
    ['Greek capitals', 'ΗΙΤLΕR'],
    ['bold maths letters', '𝐟𝐮𝐜𝐤'],
    ['script letters', '𝓼𝓱𝓲𝓽'],
    ['full-width letters', 'ｆｕｃｋ'],
    ['circled letters', 'ⓝⓘⓠⓤⓔ'],
    ['an invisible space inside a whole word', `ni${zeroWidth}que`],
  ])('reads %s', (_label, name) => {
    expect(isNameBlocked(name)).toBe(true);
  });

  it('drops invisible characters, so a blank name has no letters', () => {
    expect(foldNameForCheck(`${hangulFiller}${zeroWidth}`)).toBe('');
  });

  it.each(['Léa', 'Chloé', 'Zoë', 'Maël', 'Noémie', 'Ines'])('still lets %s through', (name) => {
    expect(isNameBlocked(name)).toBe(false);
  });

  it('reads the same look-alikes in Supabase as in the app', () => {
    const [, from, to] = lookalikeSql.match(/'(АВЕК[^']*)',\n\s*'([^']*)'/) ?? [];
    expect(from).toBe(LOOKALIKE_LETTERS.map(([letter]) => letter).join(''));
    expect(to).toBe(LOOKALIKE_LETTERS.map(([, letter]) => letter).join(''));
    expect(lookalikeSql).toContain('normalize(coalesce(p_name, \'\'), NFKC)');
  });
});
