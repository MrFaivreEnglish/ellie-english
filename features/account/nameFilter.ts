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
  // Added 2026-12-09 (20261209110000_name_filter_numbers.sql).
  'attarde', 'bamboula', 'bandeur', 'bdh', 'beaner', 'bellend', 'benladen', 'beurette', 'caca', 'chink', 'chintok',
  'faivre', 'fellation', 'fiotte', 'fuhrer', 'gogol', 'insta', 'kaka', 'killyourself', 'lopette', 'masturb',
  'moderat', 'mongol', 'nibard', 'nichon', 'nudes', 'orgasm', 'pipi', 'saleblanc', 'salearabe', 'salechinois',
  'salejuif', 'salenoir', 'salerebeu', 'salopard', 'siegheil', 'sixsept', 'sixseven', 'skank', 'snapchat',
  'sodom', 'spastic', 'suicide', 'tantouze', 'tarlouze', 'teacher', 'terrorist', 'tiktok', 'tosser', 'tranny',
  'triso', 'trouduc', 'wetback',
];

// Blocked only as a whole word ("Dominique" stays allowed, "nique" does not).
export const BLOCKED_NAME_EXACT_WORDS = [
  'anal', 'anus', 'ass', 'bite', 'catin', 'chatte', 'cock', 'con', 'conne', 'couille', 'couilles', 'cul', 'cum',
  'fag', 'fion', 'heil', 'kys', 'nik', 'nique', 'pd', 'pede', 'pedo', 'prick', 'pute', 'rape', 'rapist', 'retard',
  'salop', 'sex', 'tg', 'tits', 'zob',
  // Added 2026-12-09 (20261209110000_name_filter_numbers.sql).
  'admin', 'baise', 'chienne', 'coon', 'dyke', 'fap', 'gook', 'hoe', 'kike', 'knob', 'mme', 'mr', 'mrs', 'owner',
  'paki', 'prof', 'puceau', 'pucelle', 'spaz', 'suce', 'thot',
];

// Whole names allowed even though they contain a blocked part.
export const ALLOWED_NAMES = ['mrsfaivre'];

export const BUILT_IN_NAME_RULES: NameRule[] = [
  ...BLOCKED_NAME_PARTS.map((word) => ({ word, kind: 'part' as const })),
  ...BLOCKED_NAME_EXACT_WORDS.map((word) => ({ word, kind: 'exact' as const })),
  ...ALLOWED_NAMES.map((word) => ({ word, kind: 'allow' as const })),
];

// Emojis a name cannot contain: sexual emojis, the middle finger, monkeys (used as racist insults), weapons, drugs,
// swastikas, poo and swearing. Flags are fine. Fixed here and in public.student_name_blocked_by
// (20261209110000_name_filter_numbers.sql, kept in step by __tests__/nameFilter.test.ts): Studio's word list only
// holds letters.
export const BLOCKED_NAME_EMOJI_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x534d, 0x534d], // swastika
  [0x5350, 0x5350], // swastika
  [0x1f32d, 0x1f32e], // hot dog, taco
  [0x1f346, 0x1f346], // aubergine
  [0x1f348, 0x1f348], // melon
  [0x1f34c, 0x1f34c], // banana
  [0x1f351, 0x1f352], // peach, cherries
  [0x1f3e9, 0x1f3e9], // love hotel
  [0x1f412, 0x1f412], // monkey
  [0x1f435, 0x1f435], // monkey face
  [0x1f444, 0x1f445], // mouth, tongue
  [0x1f459, 0x1f459], // bikini
  [0x1f489, 0x1f48a], // syringe, pill
  [0x1f48b, 0x1f48b], // kiss mark
  [0x1f4a3, 0x1f4a3], // bomb
  [0x1f4a6, 0x1f4a6], // sweat droplets
  [0x1f4a9, 0x1f4a9], // pile of poo
  [0x1f51e, 0x1f51e], // no one under eighteen
  [0x1f52a, 0x1f52b], // knife, pistol
  [0x1f595, 0x1f595], // middle finger
  [0x1f608, 0x1f608], // smiling face with horns
  [0x1f60f, 0x1f60f], // smirking face
  [0x1f648, 0x1f64a], // see-no-evil, hear-no-evil, speak-no-evil monkeys
  [0x1f6ac, 0x1f6ac], // cigarette
  [0x1f924, 0x1f924], // drooling face
  [0x1f92c, 0x1f92c], // face with symbols on mouth (swearing)
  [0x1f952, 0x1f952], // cucumber
  [0x1f95c, 0x1f95c], // peanuts
  [0x1f965, 0x1f965], // coconut
  [0x1f975, 0x1f975], // hot face
  [0x1f98d, 0x1f98d], // gorilla
  [0x1f9a7, 0x1f9a7], // orangutan
  [0x1fae6, 0x1fae6], // biting lip
];

const hex = (codePoint: number) => `\\u{${codePoint.toString(16)}}`;
const BLOCKED_NAME_EMOJI = new RegExp(
  `[${BLOCKED_NAME_EMOJI_RANGES.map(([from, to]) => (from === to ? hex(from) : `${hex(from)}-${hex(to)}`)).join('')}]`,
  'u'
);

// The emoji a name may not contain, or null.
export const findBlockedNameEmoji = (name: string): string | null => name.match(BLOCKED_NAME_EMOJI)?.[0] ?? null;

// Numbers a name cannot show on their own (67 meme, 69, neo-Nazi 88 and 1488). Digits are mostly dropped before
// the word check, so they are looked at here. Digits split by spaces, dots, dashes or keycap marks count as one
// number ("6-7", "6️⃣7️⃣"), while a longer number stays fine ("2008", "1967"). Mirrored in public.student_name_blocked_by.
export const BLOCKED_NAME_NUMBERS = ['67', '69', '88', '1488'];
const DIGIT_GROUPS = /[0-9]+(?:[ ._\-️⃣]+[0-9]+)*/g;
// A drawing such as 8==D.
const DRAWING = /8=+d/i;

// The number or drawing a name may not contain, or null.
export const findBlockedNameNumber = (name: string): string | null => {
  for (const [group] of name.matchAll(DIGIT_GROUPS)) {
    const digits = group.replace(/[^0-9]/g, '');
    if (BLOCKED_NAME_NUMBERS.includes(digits)) return digits;
  }
  return DRAWING.test(name) ? '8=D' : null;
};

// Characters that show nothing, slipped between the letters of a word or used for a blank name.
export const NAME_INVISIBLE_CHARACTERS =
  /[­͏؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁤⁦-⁯ㅤ﻿ﾠ]/g;

// Cyrillic and Greek letters that look like Latin ones ("fuсk" with a Cyrillic с), read as those Latin letters.
// Fancy fonts (𝐟𝐮𝐜𝐤, ｆｕｃｋ, ⓕⓤⓒⓚ) are turned into plain letters by NFKC first. Mirrors public.fold_student_name.
export const LOOKALIKE_LETTERS: ReadonlyArray<readonly [string, string]> = [
  ['А', 'a'], ['В', 'b'], ['Е', 'e'], ['К', 'k'], ['М', 'm'], ['Н', 'h'], ['О', 'o'], ['Р', 'p'], ['С', 'c'], ['Т', 't'],
  ['У', 'y'], ['Х', 'x'], ['Ѕ', 's'], ['І', 'i'], ['Ј', 'j'],
  ['а', 'a'], ['в', 'b'], ['г', 'r'], ['е', 'e'], ['ё', 'e'], ['к', 'k'], ['м', 'm'], ['н', 'h'], ['о', 'o'], ['п', 'n'],
  ['р', 'p'], ['с', 'c'], ['т', 't'], ['у', 'y'], ['х', 'x'], ['ь', 'b'], ['і', 'i'], ['ї', 'i'], ['ј', 'j'], ['ѕ', 's'],
  ['һ', 'h'], ['ԁ', 'd'], ['ӏ', 'l'], ['ԛ', 'q'], ['ԝ', 'w'],
  ['Α', 'a'], ['Β', 'b'], ['Ε', 'e'], ['Ζ', 'z'], ['Η', 'h'], ['Ι', 'i'], ['Κ', 'k'], ['Μ', 'm'], ['Ν', 'n'], ['Ο', 'o'],
  ['Ρ', 'p'], ['Τ', 't'], ['Υ', 'y'], ['Χ', 'x'],
  ['α', 'a'], ['β', 'b'], ['γ', 'y'], ['ε', 'e'], ['η', 'n'], ['ι', 'i'], ['κ', 'k'], ['μ', 'u'], ['ν', 'v'], ['ο', 'o'],
  ['ρ', 'p'], ['τ', 't'], ['υ', 'u'], ['χ', 'x'], ['ω', 'w'],
  ['ı', 'i'], ['ɑ', 'a'], ['ɡ', 'g'],
];
const LOOKALIKES = new Map(LOOKALIKE_LETTERS);
const LOOKALIKE_PATTERN = new RegExp(`[${LOOKALIKE_LETTERS.map(([from]) => from).join('')}]`, 'g');

// Lowered, accents removed, look-alike characters read as letters. Mirrors public.fold_student_name.
export const foldNameForCheck = (value: string) =>
  value
    .normalize('NFKC')
    .replace(NAME_INVISIBLE_CHARACTERS, '')
    .replace(LOOKALIKE_PATTERN, (letter) => LOOKALIKES.get(letter) ?? letter)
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
  const symbol = findBlockedNameEmoji(name) ?? findBlockedNameNumber(name);
  if (symbol) return { word: symbol, kind: 'part' };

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
