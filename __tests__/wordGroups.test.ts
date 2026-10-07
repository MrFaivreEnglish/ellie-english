import { hasWordGroups, toWordGroups } from '../features/vocabulary/wordGroups';
import { parseWordList, wordsToText } from '../features/packs/teacherPackLogic';
import { getLessonDifficulty } from '../features/vocabulary/VocabularyScreen';

describe('word groups from the Studio word box', () => {
  const text = ['# Hobbies', 'to sing, chanter', 'to dance, danser', '# On holidays 🏖️', 'to swim; nager'].join('\n');

  it('puts the words under a # line into that group', () => {
    expect(parseWordList(text)).toEqual([
      { english: 'to sing', french: 'chanter', group: 'Hobbies' },
      { english: 'to dance', french: 'danser', group: 'Hobbies' },
      { english: 'to swim', french: 'nager', group: 'On holidays 🏖️' },
    ]);
  });

  it('leaves a plain list ungrouped and ignores a # line with nothing after it', () => {
    expect(parseWordList('cat, chat\ndog, chien')).toEqual([
      { english: 'cat', french: 'chat' },
      { english: 'dog', french: 'chien' },
    ]);
    expect(parseWordList('# Pets\n#\ncat, chat')).toEqual([{ english: 'cat', french: 'chat' }]);
  });

  it('writes the groups back as # lines, so editing shows what was typed', () => {
    const words = parseWordList(text);
    expect(parseWordList(wordsToText(words))).toEqual(words);
    expect(wordsToText(words).split('\n')[0]).toBe('# Hobbies');
  });

  it('turns grouped words into titled groups, in the order the names first appear', () => {
    expect(hasWordGroups(parseWordList(text))).toBe(true);
    expect(hasWordGroups(parseWordList('cat, chat'))).toBe(false);
    expect(toWordGroups(parseWordList(text))).toEqual([
      { category: 'Hobbies', words: [{ english: 'to sing', french: 'chanter' }, { english: 'to dance', french: 'danser' }] },
      { category: 'On holidays 🏖️', words: [{ english: 'to swim', french: 'nager' }] },
    ]);
  });

  it('puts words with no group under Other when the others have one', () => {
    const groups = toWordGroups([{ english: 'a', french: 'b' }, { english: 'c', french: 'd', group: 'Pets' }]);
    expect(groups.map((group) => group.category)).toEqual(['Other', 'Pets']);
  });
});

describe('lesson difficulty', () => {
  it('uses the lesson’s own rating, else the built-in table by title', () => {
    expect(getLessonDifficulty({ title: 'Anything', difficulty: 3 })).toBe(3);
    expect(getLessonDifficulty({ title: 'Animals' })).toBe(1);
    expect(getLessonDifficulty({ title: 'Animals', difficulty: 2 })).toBe(2);
    expect(getLessonDifficulty({ title: 'Animals', difficulty: 9 })).toBe(1);
    expect(getLessonDifficulty({ title: 'No such lesson' })).toBeUndefined();
  });
});
