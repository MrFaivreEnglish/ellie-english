import { buildSearchItems, searchItems, searchWords } from '../features/packs/searchLogic';
import type { PackDraft } from '../features/packs/teacherPackLogic';

const draft = (patch: Partial<PackDraft> = {}): PackDraft => ({
  name: '',
  welcome: '',
  showCredit: true,
  creditName: '',
  libraryIds: [],
  lessons: [],
  chapters: [],
  hiddenGrammarTopics: [],
  hiddenGrammarLessons: [],
  ...patch,
});

describe('Studio search', () => {
  it('finds the owner’s own lessons and everything built into the app', () => {
    const items = buildSearchItems(
      draft({ lessons: [{ id: 'a', title: 'Zebra words', category: 'Animals', flashcards: [] }] }),
      true
    );
    expect(items.some((item) => item.origin === 'yours' && item.kind === 'vocabulary' && item.title === 'Zebra words')).toBe(true);
    expect(items.some((item) => item.origin === 'app' && item.kind === 'chapter')).toBe(true);
    expect(items.some((item) => item.origin === 'app' && item.kind === 'grammar')).toBe(true);
    expect(items.some((item) => item.origin === 'app' && item.kind === 'vocabulary')).toBe(true);
  });

  it('gives a teacher their own lessons, chapters and the library, never the owner’s built-in chapters', () => {
    const items = buildSearchItems(draft({ lessons: [{ id: 'a', title: 'Mine', category: 'Class lessons', flashcards: [] }] }), false);
    expect(items.some((item) => item.origin === 'library')).toBe(true);
    expect(items.some((item) => item.origin === 'app')).toBe(false);
    expect(items.filter((item) => item.origin === 'yours').map((item) => item.title)).toEqual(['Mine']);
  });

  it('needs two letters, ignores accents and capitals, and ranks titles that start with the text first', () => {
    const items = buildSearchItems(
      draft({
        lessons: [
          { id: '1', title: 'My cafe', category: 'Food', flashcards: [] },
          { id: '2', title: 'Café menu', category: 'Food', flashcards: [] },
        ],
      }),
      false
    );
    expect(searchItems(items, 'c')).toEqual([]);
    const found = searchItems(items, 'CAFÉ').filter((item) => item.origin === 'yours');
    expect(found.map((item) => item.title)).toEqual(['Café menu', 'My cafe']);
  });

  it('also matches the category or level, after the titles', () => {
    const items = buildSearchItems(draft({ lessons: [{ id: '1', title: 'Pizza', category: 'Italian food', flashcards: [] }] }), true);
    expect(searchItems(items, 'italian').map((item) => item.title)).toContain('Pizza');
  });
});

describe('Studio word search', () => {
  const own = draft({
    lessons: [
      {
        id: 'a',
        title: 'Vegetables',
        category: 'Food',
        flashcards: [
          { english: 'pea', french: 'pois' },
          { english: 'leek', french: 'poireau' },
        ],
      },
    ],
  });

  it('finds a word in English or in French, with the lesson it is in', () => {
    expect(searchWords(own, false, 'poire')[0]).toMatchObject({ kind: 'word', hint: 'Vegetables', target: 'Vegetables', origin: 'yours' });
    expect(searchWords(own, false, 'leek')[0].title).toBe('leek · poireau');
  });

  it('needs two letters and ignores accents', () => {
    expect(searchWords(own, false, 'p')).toEqual([]);
    expect(searchWords(draft({ lessons: [{ id: 'b', title: 'Café', category: 'x', flashcards: [{ english: 'coffee', french: 'café' }] }] }), false, 'CAFE')[0].title).toBe('coffee · café');
  });

  it('reaches the words of the built-in lessons for the owner, and of the library for a teacher', () => {
    const owner = searchWords(draft(), true, 'the', 3);
    expect(owner.length).toBeGreaterThan(0);
    expect(owner.every((item) => item.origin === 'app')).toBe(true);
    const teacher = searchWords(draft(), false, 'the', 3);
    expect(teacher.every((item) => item.origin === 'library' && item.section === 'library')).toBe(true);
  });
});
