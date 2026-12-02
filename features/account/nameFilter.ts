// The words a student's username or name cannot contain. The list in Supabase (student_name_rules, edited from
// Studio) is the one that counts; this copy is used when the server cannot be asked, and it seeds the server list
// (see supabase/migrations/20261202100000_student_name_filter.sql, kept in step by __tests__/nameFilter.test.ts).
//
// Words are stored as plain letters a-z. A name is checked after lowering, removing accents and reading look-alike
// characters as letters ("sh1t", "$alope"), so the words never need variants for those.

export type NameRuleKind = 'part' | 'exact' | 'allow';
export type NameRule = { word: string; kind: NameRuleKind };

// Blocked anywhere in a name, even inside a longer word.
export const BLOCKED_NAME_PARTS = [
  'asshole', 'bastard', 'batard', 'batarde', 'bitch', 'bollocks', 'boob', 'bordel', 'bouffon', 'bouffonne',
  'bougnoul', 'branler', 'branleur', 'branleuse', 'bicot', 'cannabis', 'chibre', 'chinetoque', 'cocaine',
  'connard', 'connarde', 'connasse', 'couillon', 'crap', 'cunt', 'damn', 'dick', 'dildo', 'encule', 'enculee',
  'enculer', 'enfoire', 'faggot', 'fdp', 'filsdepute', 'fuck', 'fuk', 'gouine', 'grognasse', 'hentai',
  'hitler', 'horny', 'jizz', 'kkk', 'merde', 'milf', 'nazi', 'negre', 'negro', 'nigga', 'nigger', 'niktamere',
  'niquer', 'niakoue', 'ntm', 'onlyfans', 'pedophil', 'penis', 'petasse', 'porn', 'pouffiasse', 'poufiasse',
  'pussy', 'putain', 'retarded', 'salaud', 'salope', 'sexe', 'sexy', 'shit', 'slut', 'suceur', 'suceuse',
  'tafiole', 'tamere', 'tapette', 'teub', 'titties', 'twat', 'vagin', 'wank', 'whore', 'xxx', 'youpin', 'zizi',
];

// Blocked only as a whole word ("Dominique" stays allowed, "nique" does not).
export const BLOCKED_NAME_EXACT_WORDS = [
  'anal', 'anus', 'ass', 'bite', 'catin', 'chatte', 'cock', 'con', 'conne', 'couille', 'couilles', 'cul', 'cum',
  'fag', 'fion', 'heil', 'kys', 'nik', 'nique', 'pd', 'pede', 'pedo', 'prick', 'pute', 'rape', 'rapist', 'retard',
  'salop', 'sex', 'tg', 'tits', 'zob',
];

export const BUILT_IN_NAME_RULES: NameRule[] = [
  ...BLOCKED_NAME_PARTS.map((word) => ({ word, kind: 'part' as const })),
  ...BLOCKED_NAME_EXACT_WORDS.map((word) => ({ word, kind: 'exact' as const })),
];

// Lowered, accents removed, look-alike characters read as letters. Mirrors public.fold_student_name.
export const foldNameForCheck = (value: string) =>
  value
    .replace(/[œŒ]/g, 'oe')
    .replace(/[æÆ]/g, 'ae')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[0@]/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/[5$]/g, 's')
    .replace(/7/g, 't');

// "fuuuck" -> "fuck". Only words still 4 letters long once squashed are matched this way, so "xxx" does not
// become "x" and block every Alex.
const squash = (value: string) => value.replace(/([a-z])\1+/g, '$1');
const SQUASH_MIN_LENGTH = 4;

export const cleanNameRuleWord = (value: string) => foldNameForCheck(value.trim()).replace(/[^a-z]/g, '');

// The rule a name breaks, or null when it is fine.
export const findBlockedNameRule = (name: string, rules: NameRule[] = BUILT_IN_NAME_RULES): NameRule | null => {
  const folded = foldNameForCheck(name.trim());
  const compact = folded.replace(/[^a-z]/g, '');
  if (!compact) return null;
  if (rules.some((rule) => rule.kind === 'allow' && rule.word === compact)) return null;

  const squashed = squash(compact);
  const tokens = folded.split(/[^a-z]+/).filter(Boolean);
  return (
    rules.find((rule) => {
      if (rule.kind === 'part') {
        if (compact.includes(rule.word)) return true;
        const squashedWord = squash(rule.word);
        return squashedWord.length >= SQUASH_MIN_LENGTH && squashed.includes(squashedWord);
      }
      if (rule.kind === 'exact') return compact === rule.word || tokens.includes(rule.word);
      return false;
    }) ?? null
  );
};

export const isNameBlocked = (name: string, rules?: NameRule[]) => findBlockedNameRule(name, rules) !== null;
