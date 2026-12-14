import type { Exercise } from '../grammar/grammarExercises/GrammarExerciseUtils';
import {
  BATTLE_GAMES,
  BATTLE_GRAMMAR_QUESTIONS,
  battleWordsFrom,
  pickGrammarExercises,
  pickWritingWords,
  type BattleGameKind,
  type BattleTopic,
  type BattleWord,
} from './battleLogic';

export const BATTLE_THEME_MATCHING_WORDS = 24;

export type BattleThemeKind = 'vocabulary' | 'grammar';

export const BATTLE_THEME_MIN_WORDS = 6;

// Generic set names never join two lessons into one topic.
const GENERIC_SECTIONS = new Set(['actions', 'people', 'objects', 'other', 'elements', 'concepts', 'adjectives', 'feelings', 'emotions', 'goals', 'jobs', 'food', 'animals', 'characters', 'specific vocabulary']);

// A grammar lesson with practiceType 'vocabulary' (the irregular verbs) is a word list: its flashcards play
// as Matching and Writing.
export type BattleThemeGrammarLesson = {
  exercises?: Exercise[];
  availableModes?: Parameters<typeof pickGrammarExercises>[1];
  practiceType?: string;
  flashcards?: unknown;
};

const isWordListLesson = (lesson: BattleThemeGrammarLesson) => lesson?.practiceType === 'vocabulary';

export type BattleTheme = {
  id: string;
  kind: BattleThemeKind;
  title: string;
  group: string;
  source: string;
  words: BattleWord[];
  grammarLessons: BattleThemeGrammarLesson[];
  lessonCount: number;
};

const shuffle = <T,>(items: T[], random: () => number) => {
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
};

export const themeWordsFrom = (lessons: unknown[], wordsOf: (lesson: any) => { english?: unknown; french?: unknown }[]) => {
  const seen = new Set<string>();
  const words: BattleWord[] = [];
  lessons.forEach((lesson) => {
    wordsOf(lesson).forEach((raw) => {
      const english = String(raw?.english ?? '').trim();
      const french = String(raw?.french ?? '').trim();
      const key = `${english.toLowerCase()}|${french.toLowerCase()}`;
      if (!english || !french || seen.has(key)) return;
      seen.add(key);
      words.push({ english, french });
    });
  });
  return words;
};

const playableGrammar = (lessons: BattleThemeGrammarLesson[]) =>
  lessons.filter((lesson) => lesson.practiceType !== 'vocabulary' && Array.isArray(lesson.exercises) && lesson.exercises.length > 0);

export const makeBattleTheme = (
  kind: BattleThemeKind,
  title: string,
  words: BattleWord[],
  grammarLessons: BattleThemeGrammarLesson[],
  lessonCount: number,
  group = '',
  source = ''
): BattleTheme => ({
  id: `${kind}:${group}:${title}`,
  kind,
  title,
  group,
  source,
  words,
  grammarLessons: playableGrammar(grammarLessons),
  lessonCount,
});

type ThemeLesson = { title?: unknown; flashcards?: unknown };
type ThemeGroup = { title: string; lessons: unknown[] };

const sectionKey = (name: string) =>
  name.replace(/[^\p{L}\p{N}\s'&/-]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

const TITLE_FILLERS = new Set(['the', 'a', 'an', 'my', 'basics', 'basic', 'plus', 'level', 'lvl']);

const topicWords = (title: string) =>
  sectionKey(title)
    .split(' ')
    .filter((word) => word && !TITLE_FILLERS.has(word) && !/^\d+$/.test(word) && word !== '+')
    .map((word) => (word.length > 3 ? word.replace(/s$/, '') : word));

const topicTitle = (titles: string[], groupTitle: string) => {
  if (titles.length === 1) return titles[0];
  const lists = titles.map(topicWords);
  let shared = 0;
  while (lists.every((words) => shared < words.length && words[shared] === lists[0][shared])) shared += 1;
  if (!shared) return titles.length === 2 ? titles.join(' & ') : groupTitle;
  const firstWords = titles[0].replace(/[^\p{L}\p{N}\s'&/-]/gu, ' ').split(/\s+/).filter((word) => word && !TITLE_FILLERS.has(word.toLowerCase()));
  return firstWords.slice(0, shared).join(' ');
};

export const vocabularyTopicThemes = (groups: ThemeGroup[]): BattleTheme[] =>
  groups.flatMap((group) => {
    const lessons = group.lessons as ThemeLesson[];
    const parent = lessons.map((_, index) => index);
    const find = (index: number): number => (parent[index] === index ? index : (parent[index] = find(parent[index])));
    const join = (a: number, b: number) => {
      parent[find(a)] = find(b);
    };
    const byFirstWord = new Map<string, number>();
    const bySection = new Map<string, number>();
    lessons.forEach((lesson, index) => {
      const [firstWord] = topicWords(String(lesson?.title ?? ''));
      if (firstWord) {
        if (byFirstWord.has(firstWord)) join(index, byFirstWord.get(firstWord)!);
        else byFirstWord.set(firstWord, index);
      }
      (Array.isArray(lesson?.flashcards) ? (lesson.flashcards as { category?: unknown }[]) : []).forEach((section) => {
        const key = typeof section?.category === 'string' ? sectionKey(section.category) : '';
        if (!key || GENERIC_SECTIONS.has(key)) return;
        if (bySection.has(key)) join(index, bySection.get(key)!);
        else bySection.set(key, index);
      });
    });

    const topics = new Map<number, ThemeLesson[]>();
    lessons.forEach((lesson, index) => topics.set(find(index), [...(topics.get(find(index)) ?? []), lesson]));
    return [...topics.values()]
      .map((topic) => {
        const titles = topic.map((lesson) => String(lesson?.title ?? '').trim()).filter(Boolean);
        const words = themeWordsFrom(topic, getThemeLessonWords);
        return makeBattleTheme('vocabulary', topicTitle(titles, group.title), words, [], topic.length, group.title, titles.length > 1 ? titles.join(', ') : '');
      })
      .filter((theme) => theme.words.length >= BATTLE_THEME_MIN_WORDS);
  });

const getThemeLessonWords = (lesson: ThemeLesson): { english?: unknown; french?: unknown }[] => {
  const cards = Array.isArray(lesson?.flashcards) ? (lesson.flashcards as { words?: unknown }[]) : [];
  return Array.isArray(cards[0]?.words) ? cards.flatMap((set) => (Array.isArray(set.words) ? set.words : [])) : (cards as { english?: unknown; french?: unknown }[]);
};

export const grammarSubgroupThemes = (
  stages: { title: string; subcategories: { title: string; lessons: BattleThemeGrammarLesson[] }[] }[]
): BattleTheme[] =>
  stages.flatMap((stage) =>
    stage.subcategories.map((subgroup) =>
      makeBattleTheme(
        'grammar',
        subgroup.title,
        themeWordsFrom(subgroup.lessons.filter(isWordListLesson), getThemeLessonWords),
        subgroup.lessons,
        subgroup.lessons.length,
        stage.title,
        `${subgroup.lessons.length} lesson${subgroup.lessons.length > 1 ? 's' : ''}`
      )
    )
  ).filter((theme) => theme.grammarLessons.length > 0 || theme.words.length >= BATTLE_THEME_MIN_WORDS);

// A grammar group made of word lists (the irregular verbs): one game per lesson, for its own tournaments. A
// lesson that holds every other one ("All Irregular Verbs") is left out.
const WORD_LIST_MIN_WORDS = 4;

export const wordListThemes = (group: string, lessons: (BattleThemeGrammarLesson & { title?: unknown })[]): BattleTheme[] => {
  const keyOf = (word: BattleWord) => `${word.english.toLowerCase()}|${word.french.toLowerCase()}`;
  const lists = lessons
    .filter(isWordListLesson)
    .map((lesson) => ({ lesson, words: themeWordsFrom([lesson], getThemeLessonWords) }));
  return lists
    .filter((list, index) => {
      const own = new Set(list.words.map(keyOf));
      const others = lists.filter((_, other) => other !== index);
      const holdsAll = others.length >= 2 && others.every((other) => other.words.every((word) => own.has(keyOf(word))));
      return !holdsAll && list.words.length >= WORD_LIST_MIN_WORDS;
    })
    .map(({ lesson, words }) => {
      const title = String(lesson.title ?? '').trim();
      return makeBattleTheme('vocabulary', title.replace(/^[^:]*:\s*/, '') || title || group, words, [], 1, group);
    });
};

export const battleThemeGames = (theme: BattleTheme): BattleGameKind[] =>
  BATTLE_GAMES.filter((game) => (game === 'grammar' ? theme.grammarLessons.length > 0 : theme.words.length >= 2));

export const battleThemeTopic = (
  theme: BattleTheme,
  game: BattleGameKind,
  random: () => number = Math.random
): BattleTopic | null => {
  if (game === 'grammar') {
    const questions = theme.grammarLessons.flatMap((lesson) =>
      pickGrammarExercises(lesson.exercises ?? [], lesson.availableModes, random)
    );
    const exercises = shuffle(questions, random).slice(0, BATTLE_GRAMMAR_QUESTIONS);
    return exercises.length >= 2 ? { game, lessonTitle: theme.title, words: [], exercises } : null;
  }
  const words = battleWordsFrom(theme.words);
  if (words.length < 2) return null;
  const picked = game === 'writing' ? pickWritingWords(words, random) : shuffle(words, random).slice(0, BATTLE_THEME_MATCHING_WORDS);
  return { game, lessonTitle: theme.title, words: picked };
};

export const battleThemeSeries = (theme: BattleTheme, random: () => number = Math.random): BattleTopic[] =>
  battleThemeGames(theme)
    .map((game) => battleThemeTopic(theme, game, random))
    .filter((topic): topic is BattleTopic => !!topic);

export type BattleCupKind = 'year' | 'vocabulary' | 'grammar';
export type BattleCupRace = { theme: BattleTheme; game: BattleGameKind };
export type BattleCup = {
  id: string;
  kind: BattleCupKind;
  title: string;
  group: string;
  number: number;
  races: BattleCupRace[];
  icon?: string;
  color?: string;
};

export const BATTLE_CUP_RACES = 4;

const racesOf = (themes: BattleTheme[]): BattleCupRace[] => {
  let wordRaces = 0;
  return themes.flatMap((theme): BattleCupRace[] => {
    const games = battleThemeGames(theme);
    if (games.includes('grammar')) return [{ theme, game: 'grammar' }];
    if (!games.length) return [];
    const game: BattleGameKind = wordRaces % 2 === 0 || !games.includes('writing') ? 'matching' : 'writing';
    wordRaces += 1;
    return [{ theme, game }];
  });
};

export const cupsFrom = (
  kind: BattleCupKind,
  name: string,
  themes: BattleTheme[],
  look: { icon?: string; color?: string } = {}
): BattleCup[] => {
  const races = racesOf(themes);
  const chunks: BattleCupRace[][] = [];
  for (let i = 0; i < races.length; i += BATTLE_CUP_RACES) chunks.push(races.slice(i, i + BATTLE_CUP_RACES));
  if (chunks.length > 1 && chunks[chunks.length - 1].length < 3) {
    const last = chunks.pop()!;
    chunks[chunks.length - 1].push(...last);
  }
  const named = chunks.filter((chunk) => chunk.length >= 2);
  return named.map((chunk, index) => {
    const title = named.length > 1 ? `${name} ${index + 1}` : name;
    return { id: `${kind}:${title}`, kind, title, group: name, number: index + 1, races: chunk, ...look };
  });
};

export const battleCupTopics = (cup: BattleCup, random: () => number = Math.random): BattleTopic[] =>
  cup.races
    .map((race) => battleThemeTopic(race.theme, race.game, random))
    .filter((topic): topic is BattleTopic => !!topic)
    .map((topic) => ({ ...topic, lessonTitle: `${cup.title} · ${topic.lessonTitle}`.slice(0, 80) }));

export const yearThemes = (
  yearTitle: string,
  links: ({ target: 'vocabulary'; lesson: unknown } | { target: 'grammar'; lesson: BattleThemeGrammarLesson & { title?: unknown } })[]
): BattleTheme[] =>
  links.flatMap((link): BattleTheme[] => {
    const title = String((link.lesson as { title?: unknown })?.title ?? '').trim() || yearTitle;
    if (link.target === 'grammar' && !isWordListLesson(link.lesson)) return [makeBattleTheme('grammar', title, [], [link.lesson], 1, yearTitle)];
    const words = themeWordsFrom([link.lesson], getThemeLessonWords);
    return words.length >= BATTLE_THEME_MIN_WORDS ? [makeBattleTheme('vocabulary', title, words, [], 1, yearTitle)] : [];
  });
