import fs from 'fs';
import path from 'path';

import {
  BLOCKED_NAME_EXACT_WORDS,
  BLOCKED_NAME_PARTS,
  cleanNameRuleWord,
  findBlockedNameRule,
  isNameBlocked,
} from '../features/account/nameFilter';

const sql = fs
  .readFileSync(path.join(__dirname, '../supabase/migrations/20261202100000_student_name_filter.sql'), 'utf8')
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
    const seed = sql.slice(sql.indexOf('insert into public.student_name_rules'), sql.indexOf('on conflict (word) do nothing'));
    const rows = [...seed.matchAll(/\('([a-z]+)', '(part|exact)'\)/g)].map((match) => `${match[2]}:${match[1]}`).sort();
    const expected = [
      ...BLOCKED_NAME_PARTS.map((word) => `part:${word}`),
      ...BLOCKED_NAME_EXACT_WORDS.map((word) => `exact:${word}`),
    ].sort();
    expect(rows).toEqual(expected);
  });

  it('folds look-alike characters the same way as the app', () => {
    const [, from, to] = sql.match(/'(àá[^']*)',\n\s*'([^']*)'/) ?? [];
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
