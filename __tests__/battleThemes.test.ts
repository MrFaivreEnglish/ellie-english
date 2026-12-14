import { seededRandom } from '../features/vocabulary/vocabularyUtils';
import {
  BATTLE_THEME_MATCHING_WORDS,
  battleThemeGames,
  battleThemeSeries,
  battleThemeTopic,
  makeBattleTheme,
  themeWordsFrom,
} from '../features/battle/battleThemes';

const lessonOf = (prefix: string, count: number) => ({
  words: Array.from({ length: count }, (_, i) => ({ english: `${prefix}${i}`, french: `${prefix}-fr${i}` })),
});
const wordsOf = (lesson: any) => lesson.words ?? [];
const grammarLesson = (name: string, count: number) => ({
  exercises: Array.from({ length: count }, (_, i) => ({ question: `${name} ${i}`, answer: true })),
});

describe('themed battles', () => {
  it('pools the words of every lesson once', () => {
    const words = themeWordsFrom([lessonOf('cat', 3), lessonOf('cat', 2), lessonOf('dog', 1)], wordsOf);
    expect(words.map((word) => word.english)).toEqual(['cat0', 'cat1', 'cat2', 'dog0']);
  });

  it('offers only the games the theme has something for', () => {
    const words = themeWordsFrom([lessonOf('a', 5)], wordsOf);
    expect(battleThemeGames(makeBattleTheme('vocabulary', 'Basics', words, [], 1))).toEqual(['matching', 'writing']);
    expect(battleThemeGames(makeBattleTheme('grammar', 'Essentials', [], [grammarLesson('g', 4)], 1))).toEqual(['grammar']);
    expect(battleThemeGames(makeBattleTheme('grammar', 'Empty', [], [{ practiceType: 'vocabulary', exercises: [] }], 1))).toEqual([]);
  });

  it('draws 24 words for Matching, 15 for Writing and 10 questions mixed from several lessons', () => {
    const words = themeWordsFrom([lessonOf('a', 30), lessonOf('b', 30)], wordsOf);
    const theme = makeBattleTheme('vocabulary', '6e', words, [grammarLesson('Be', 8), grammarLesson('Have', 8)], 4);
    const random = seededRandom(7);

    expect(battleThemeTopic(theme, 'matching', random)).toMatchObject({ game: 'matching', lessonTitle: '6e' });
    expect(battleThemeTopic(theme, 'matching', random)!.words).toHaveLength(BATTLE_THEME_MATCHING_WORDS);
    expect(battleThemeTopic(theme, 'writing', random)!.words).toHaveLength(15);
    const grammar = battleThemeTopic(theme, 'grammar', random)!;
    expect(grammar.exercises).toHaveLength(10);
    const sources = new Set(grammar.exercises!.map((exercise) => exercise.question.split(' ')[0]));
    expect(sources.size).toBe(2);
  });

  it('makes a series of every game the theme has', () => {
    const theme = makeBattleTheme('vocabulary', '6e', themeWordsFrom([lessonOf('a', 10)], wordsOf), [grammarLesson('Be', 5)], 2);
    expect(battleThemeSeries(theme).map((topic) => topic.game)).toEqual(['matching', 'writing', 'grammar']);
  });
});

describe('topics and tournaments', () => {
  const { vocabularyTopicThemes, grammarSubgroupThemes, cupsFrom, battleCupTopics } = require('../features/battle/battleThemes');
  const set = (category: string, prefix: string, count = 6) => ({
    category,
    words: Array.from({ length: count }, (_, i) => ({ english: `${prefix}${i}`, french: `${prefix}-fr${i}` })),
  });
  const titles = (themes: { title: string }[]) => themes.map((theme) => theme.title);

  it('joins levels of a topic and lessons sharing a set, never generic sets', () => {
    const themes = vocabularyTopicThemes([{
      title: 'People',
      lessons: [
        { title: 'Personality Basics', flashcards: [set('Kind', 'nice')] },
        { title: 'Personality +', flashcards: [set('Mean', 'rude')] },
        { title: 'Date', flashcards: [set('Months 📆', 'jan')] },
        { title: 'Months and Seasons', flashcards: [set('Months', 'feb')] },
        { title: 'Detective', flashcards: [set('Actions', 'look')] },
        { title: 'Dystopia', flashcards: [set('Actions', 'fight')] },
      ],
    }]);
    expect(titles(themes)).toEqual(['Personality', 'Date & Months and Seasons', 'Detective', 'Dystopia']);
    expect(themes[0].words).toHaveLength(12);
    expect(themes[1].source).toBe('Date, Months and Seasons');
  });

  it('makes a grammar topic of each sub-group with questions', () => {
    const lesson = { exercises: [{ question: 'Q', answer: true }] };
    const themes = grammarSubgroupThemes([{ title: 'Essentials', subcategories: [
      { title: 'Temps du présent', lessons: [lesson, lesson] },
      { title: 'Empty', lessons: [{ practiceType: 'vocabulary' }] },
    ] }]);
    expect(titles(themes)).toEqual(['Temps du présent']);
  });

  it('cuts topics into tournaments of 4 games, alternating Matching and Writing, a short last one joining the one before', () => {
    const topic = (title: string) => makeBattleTheme('vocabulary', title, themeWordsFrom([lessonOf(title, 8)], wordsOf), [], 1);
    const grammar = makeBattleTheme('grammar', 'Be', [], [grammarLesson('Be', 4)], 1);
    const cups = cupsFrom('year', '6e', ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map(topic).concat([grammar]));
    expect(titles(cups)).toEqual(['6e 1', '6e 2']);
    expect(cups[0].races.map((race: { game: string }) => race.game)).toEqual(['matching', 'writing', 'matching', 'writing']);
    expect(cups[1].races).toHaveLength(5);
    expect(cups[1].races[4]).toMatchObject({ game: 'grammar' });
    expect(titles(cupsFrom('vocabulary', 'Basics', ['A', 'B'].map(topic)))).toEqual(['Basics']);
    expect(cupsFrom('vocabulary', 'Tiny', ['A'].map(topic))).toEqual([]);
  });

  it('names the tournament in every game title', () => {
    const topic = (title: string) => makeBattleTheme('vocabulary', title, themeWordsFrom([lessonOf(title, 8)], wordsOf), [], 1);
    const [cup] = cupsFrom('vocabulary', 'Basics', ['Numbers', 'Colours'].map(topic));
    expect(battleCupTopics(cup).map((game: { lessonTitle: string }) => game.lessonTitle)).toEqual(['Basics · Numbers', 'Basics · Colours']);
  });
});

describe('irregular verbs in battles', () => {
  const verbs = (count: number) => ({
    title: 'Irregular Verbs 1',
    practiceType: 'vocabulary',
    flashcards: Array.from({ length: count }, (_, i) => ({ english: `went${i} gone${i}`, french: `go${i}` })),
  });

  it('plays a word-list grammar lesson as Matching and Writing', () => {
    const { grammarSubgroupThemes } = require('../features/battle/battleThemes');
    const [theme] = grammarSubgroupThemes([{ title: 'Irregular Verbs', subcategories: [{ title: 'Special ones', lessons: [verbs(10)] }] }]);
    expect(theme.words).toHaveLength(10);
    expect(theme.grammarLessons).toHaveLength(0);
    expect(battleThemeGames(theme)).toEqual(['matching', 'writing']);
  });

  it('keeps irregular verbs in a school year tournament', () => {
    const { yearThemes } = require('../features/battle/battleThemes');
    const themes = yearThemes('5e', [{ target: 'grammar', lesson: verbs(8) }]);
    expect(themes).toHaveLength(1);
    expect(battleThemeGames(themes[0])).toEqual(['matching', 'writing']);
  });
});

describe('irregular verbs tournaments', () => {
  it('makes two tournaments of four games from the eight lessons, without the All lesson', () => {
    const { grammarCategories } = require('../content/lessons/grammarRegistry');
    const { wordListThemes, cupsFrom } = require('../features/battle/battleThemes');
    const subgroup = grammarCategories
      .flatMap((stage: any) => stage.subcategories)
      .find((sub: any) => sub.title === 'Irregular Verbs');
    const themes = wordListThemes(subgroup.title, subgroup.lessons);
    expect(themes).toHaveLength(8);
    expect(themes.map((theme: any) => theme.title)).not.toContain('All Irregular Verbs');
    expect(themes[0].title).toBe('Irréguliers spéciaux');

    const cups = cupsFrom('grammar', 'Irregular Verbs', themes);
    expect(cups.map((cup: any) => cup.title)).toEqual(['Irregular Verbs 1', 'Irregular Verbs 2']);
    expect(cups[0].races.map((race: any) => race.game)).toEqual(['matching', 'writing', 'matching', 'writing']);
  });
});
