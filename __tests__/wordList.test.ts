import { groupWords, parseWordList, wordListProblems } from '../features/packs/teacherPackLogic';

describe('which lines of a word list will not be shown', () => {
  it('finds nothing wrong in a clean list with groups', () => {
    expect(wordListProblems('# Vegetables\npea, pois\ncarrot, carotte\n\n# Fruit\napple\tpomme')).toEqual([]);
  });

  it('names a line with no French word, a line with nothing before the separator, and a line with no separator at all', () => {
    const problems = wordListProblems('pea, pois\ncourgette,\n, chou\nleek');
    expect(problems).toEqual([
      { line: 2, text: 'courgette', reason: 'noFrench' },
      { line: 3, text: ', chou', reason: 'noEnglish' },
      { line: 4, text: 'leek', reason: 'noFrench' },
    ]);
  });

  it('agrees with the parser: every line it reports is a line the parser drops, and the others are kept', () => {
    const text = '# A\npea, pois\ncourgette,\nleek;poireau\nonlyenglish\n# B\nnut\tnoix';
    const kept = parseWordList(text).length;
    const lines = text.split('\n').filter((line) => line.trim() && !line.startsWith('#')).length;
    expect(kept + wordListProblems(text).length).toBe(lines);
  });

  it('keeps a comma inside the French side: only the first separator splits', () => {
    expect(parseWordList('peas, pois, petits pois')).toEqual([{ english: 'peas', french: 'pois, petits pois' }]);
    expect(wordListProblems('peas, pois, petits pois')).toEqual([]);
  });
});

describe('the groups the students will see', () => {
  it('keeps the groups in the order they were written, and the words of a group together', () => {
    const words = parseWordList('# Veg\npea, pois\n# Fruit\napple, pomme\n# Veg\nleek, poireau');
    // parseWordList keeps the group name on each word; a group written twice is one group.
    expect(groupWords(words).map((group) => [group.name, group.words.length])).toEqual([
      ['Veg', 2],
      ['Fruit', 1],
    ]);
  });

  it('puts words with no group together under an empty name', () => {
    expect(groupWords(parseWordList('a, b\nc, d'))).toEqual([{ name: '', words: [{ english: 'a', french: 'b' }, { english: 'c', french: 'd' }] }]);
  });
});

import { summariseWeek } from '../features/packs/historySeries';

describe('the week on the Overview', () => {
  const today = new Date('2026-10-28T10:00:00Z');

  it('covers seven days ending today, fills the quiet days with zero, and marks today', () => {
    const week = summariseWeek([{ day: '2026-10-26', opens: 6, accounts: 4 }, { day: '2026-10-28', opens: 3, accounts: 0 }], today);
    expect(week.days.map((day) => day.day)).toEqual(['2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27', '2026-10-28']);
    expect(week.days.map((day) => day.total)).toEqual([0, 0, 0, 0, 6, 0, 3]);
    expect(week.days[6].isToday).toBe(true);
    expect(week.days.slice(0, 6).some((day) => day.isToday)).toBe(false);
  });

  it('adds up so that signed in plus without an account is the total (the "6 (4)" labels: 2 without, 4 with)', () => {
    const week = summariseWeek([{ day: '2026-10-26', opens: 6, accounts: 4 }, { day: '2026-10-27', opens: 33, accounts: 16 }], today);
    expect(week.total).toBe(39);
    expect(week.signedIn).toBe(20);
    expect(week.anonymous).toBe(19);
    expect(week.signedIn + week.anonymous).toBe(week.total);
    expect(week.days[4]).toMatchObject({ total: 6, signedIn: 4, anonymous: 2 });
  });

  it('never counts more signed-in openings than openings', () => {
    expect(summariseWeek([{ day: '2026-10-28', opens: 2, accounts: 5 }], today).days[6]).toMatchObject({ signedIn: 2, anonymous: 0 });
  });

  it('counts everything as without an account when no row says how many had an account', () => {
    const week = summariseWeek([{ day: '2026-10-28', opens: 4 }], today);
    expect(week.hasSplit).toBe(false);
    expect(week.anonymous).toBe(4);
    expect(week.signedIn).toBe(0);
  });
});
