jest.mock('../lib/config', () => ({
  teacherFeaturesEnabled: true,
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));
jest.mock('../features/account/accountStorage', () => ({
  getSignedInAccountAccessToken: jest.fn(() => Promise.resolve('teacher-token')),
}));

import { vocabularyLessons } from '../content/lessons/vocabularyRegistry';
import {
  createTeacherPack,
  fetchTeacherSpace,
  publishTeacherPack,
} from '../features/packs/teacherPackApi';
import {
  isWebUrl,
  parseWordList,
  sameContent,
  toggleLibraryCategory,
  toggleLibraryId,
} from '../features/packs/teacherPackLogic';
import libraryIds from './fixtures/libraryVocabIds.json';
import { filterGrammarCategories, flattenGrammarLessons } from '../features/packs/packLibrary';
import type { PackDraft } from '../features/packs/teacherPackLogic';

const draft = (patch: Partial<PackDraft> = {}): PackDraft => ({
  name: 'A',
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

describe('library ids teachers rely on', () => {
  const currentIds = vocabularyLessons.map((lesson: any) => String(lesson.id));

  it('are unique and non-empty', () => {
    expect(currentIds.every((id) => id.length > 0 && id !== 'undefined')).toBe(true);
    expect(new Set(currentIds).size).toBe(currentIds.length);
  });

  // Packs store lesson ids. Removing or changing one silently drops it from every class using it.
  // New lessons are fine; if you retire a lesson on purpose, remove its id from the fixture.
  it('still contain every id that existed when packs shipped', () => {
    const missing = (libraryIds as string[]).filter((id) => !currentIds.includes(id));
    expect(missing).toEqual([]);
  });
});

describe('parseWordList', () => {
  it('reads comma, semicolon and tab separated lines', () => {
    expect(parseWordList('pea, pois\ncarrot; carotte\nleek\tpoireau')).toEqual([
      { english: 'pea', french: 'pois' },
      { english: 'carrot', french: 'carotte' },
      { english: 'leek', french: 'poireau' },
    ]);
  });

  it('skips blank lines and lines without a translation, and handles CRLF', () => {
    expect(parseWordList('pea,pois\r\n\r\nonlyenglish\r\n , x\r\nleek,poireau')).toEqual([
      { english: 'pea', french: 'pois' },
      { english: 'leek', french: 'poireau' },
    ]);
  });
});

describe('library selection', () => {
  it('toggles a single lesson', () => {
    expect(toggleLibraryId(['1'], '2')).toEqual(['1', '2']);
    expect(toggleLibraryId(['1', '2'], '1')).toEqual(['2']);
  });

  it('selects the rest of a category, then clears it', () => {
    const picked = toggleLibraryCategory(['1'], ['1', '2', '3']);
    expect(picked).toEqual(['1', '2', '3']);
    expect(toggleLibraryCategory(picked, ['1', '2', '3'])).toEqual([]);
  });

  it('keeps other categories when clearing one', () => {
    expect(toggleLibraryCategory(['1', '2', '9'], ['1', '2'])).toEqual(['9']);
  });

  it('detects unchanged content regardless of id order', () => {
    const a = draft({ libraryIds: ['1', '2'], hiddenGrammarTopics: ['x', 'y'] });
    expect(sameContent(a, { ...a, libraryIds: ['2', '1'], hiddenGrammarTopics: ['y', 'x'] })).toBe(true);
    expect(sameContent(a, { ...a, name: 'B' })).toBe(false);
    expect(sameContent(a, { ...a, libraryIds: ['1'] })).toBe(false);
  });

  it('notices a changed welcome message, hidden topic or chapter', () => {
    const a = draft();
    expect(sameContent(a, { ...a, welcome: 'Hi' })).toBe(false);
    expect(sameContent(a, { ...a, hiddenGrammarTopics: ['x'] })).toBe(false);
    expect(sameContent(a, { ...a, chapters: [{ id: 'c', categoryTitle: '6B', title: 'T', url: 'https://x.y' }] })).toBe(false);
  });

  it('only accepts http(s) links for chapters', () => {
    expect(isWebUrl('https://docs.google.com/x')).toBe(true);
    expect(isWebUrl(' http://a.b ')).toBe(true);
    expect(isWebUrl('javascript:alert(1)')).toBe(false);
    expect(isWebUrl('ftp://a.b')).toBe(false);
    expect(isWebUrl('not a link')).toBe(false);
  });
});

describe('teacher pack api', () => {
  const calls: { url: string; init?: any }[] = [];
  const respond = (body: unknown, ok = true, status = 200) => {
    (globalThis as any).fetch = jest.fn((url: string, init?: any) => {
      calls.push({ url, init });
      return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
    });
  };

  beforeEach(() => {
    calls.length = 0;
  });

  it('loads the teacher space with the signed-in token', async () => {
    respond({
      isTeacher: true,
      packs: [{
        code: 'ABCD-23', name: '6B', version: 3, publishedAt: 'x',
        payload: { libraryVocabIds: ['47', 5], customVocabularyLessons: [{ id: 'pack-1', title: 'Veg', flashcards: [{ english: 'pea', french: 'pois' }] }] },
      }],
    });
    const space = await fetchTeacherSpace();
    expect(calls[0].url).toBe('https://example.supabase.co/functions/v1/class-packs');
    expect(calls[0].init.headers.Authorization).toBe('Bearer teacher-token');
    expect(space.isTeacher).toBe(true);
    expect(space.packs[0].libraryIds).toEqual(['47']);
    expect(space.packs[0].lessons[0]).toMatchObject({ id: 'pack-1', title: 'Veg', category: 'Class lessons' });
    // A pack published before settings existed still loads, with nothing hidden.
    expect(space.packs[0]).toMatchObject({ welcome: '', hiddenGrammarTopics: [], chapters: [] });
  });

  it('creates a class by name', async () => {
    respond({ code: 'ABCD-23', name: '6B', version: 1, publishedAt: 'x', payload: {} });
    const pack = await createTeacherPack('6B');
    expect(JSON.parse(calls[0].init.body)).toEqual({ action: 'create', name: '6B' });
    expect(pack).toMatchObject({ code: 'ABCD-23', libraryIds: [], lessons: [] });
  });

  it('publishes library ids and own lessons', async () => {
    respond({ version: 2, publishedAt: 'now' });
    const result = await publishTeacherPack({
      ...draft({
        name: '6B', welcome: 'Hello 6B', libraryIds: ['47'], hiddenGrammarTopics: ['Futur'],
        lessons: [{ id: 'pack-1', title: 'Veg', category: 'Class lessons', flashcards: [{ english: 'pea', french: 'pois' }] }],
        chapters: [{ id: 'chapter-1', categoryTitle: '6B', title: 'Unit 1', url: 'https://x.y', appLinks: [{ target: 'vocabulary', lessonTitle: 'Veg', lessonId: 'pack-1' }, { target: 'grammar', lessonTitle: 'Le verbe BE', lessonId: '43' }] }],
      }),
      code: 'ABCD-23',
    });
    const body = JSON.parse(calls[0].init.body);
    expect(body).toMatchObject({ action: 'publish', code: 'ABCD-23', name: '6B', libraryVocabIds: ['47'] });
    expect(body.customVocabularyLessons[0].flashcards).toEqual([{ english: 'pea', french: 'pois' }]);
    expect(body).toMatchObject({ welcome: 'Hello 6B', hiddenGrammarTopics: ['Futur'] });
    expect(body.customChapters[0]).toMatchObject({ id: 'chapter-1', appLinks: [{ lessonId: 'pack-1' }, { target: 'grammar', lessonId: '43' }] });
    expect(result).toEqual({ version: 2, publishedAt: 'now' });
  });

  it('surfaces the server error message', async () => {
    respond({ error: 'Class not found.' }, false, 404);
    await expect(publishTeacherPack({ ...draft(), code: 'X' })).rejects.toThrow('Class not found.');
  });
});

describe('hiding grammar topics', () => {
  const levels = [
    { group: 'a', subcategories: [{ title: 'Futur', lessons: [{ title: 'Will' }] }, { title: 'Modaux', lessons: [{ title: 'Can' }] }] },
    { group: 'b', subcategories: [{ title: 'Conditions', lessons: [{ title: 'If' }] }] },
  ];

  it('shows everything when nothing is hidden (default Ellie)', () => {
    expect(filterGrammarCategories(levels, [])).toBe(levels);
  });

  it('removes hidden subcategories and the levels they empty', () => {
    const visible = filterGrammarCategories(levels, ['Conditions', 'Futur']);
    expect(visible.map((level) => level.group)).toEqual(['a']);
    expect(flattenGrammarLessons(visible)).toEqual([{ title: 'Can' }]);
  });

  it('only uses topic names that exist in the real grammar registry', () => {
    const { grammarCategories } = require('../content/lessons/grammarRegistry');
    const titles = grammarCategories.flatMap((level: any) => level.subcategories.map((sub: any) => sub.title));
    expect(titles.length).toBeGreaterThan(10);
    expect(new Set(titles).size).toBe(titles.length);
  });
});

describe('library lesson word counts', () => {
  it('counts flat lists and grouped lists', () => {
    const { countLessonWords } = require('../features/packs/teacherPackLogic');
    expect(countLessonWords({ flashcards: [{}, {}, {}] })).toBe(3);
    expect(countLessonWords({ flashcards: [{ words: [{}, {}] }, { words: [{}] }] })).toBe(3);
    expect(countLessonWords({ flashcards: [] })).toBe(0);
    expect(countLessonWords(null)).toBe(0);
  });

  it('gives every real library lesson a word count', () => {
    const { countLessonWords } = require('../features/packs/teacherPackLogic');
    const empty = vocabularyLessons.filter((lesson: any) => countLessonWords(lesson) === 0).map((lesson: any) => lesson.title);
    expect(empty).toEqual([]);
  });
});

describe('editing a lesson keeps its words intact', () => {
  const { parseWordList: parse, wordsToText } = require('../features/packs/teacherPackLogic');

  it('keeps commas inside a translation when the separator is a tab or semicolon', () => {
    expect(parse('peas\tpois, petits pois\nbean; haricot, fève')).toEqual([
      { english: 'peas', french: 'pois, petits pois' },
      { english: 'bean', french: 'haricot, fève' },
    ]);
  });

  it('still splits a plain comma line at the first comma', () => {
    expect(parse('pea, pois')).toEqual([{ english: 'pea', french: 'pois' }]);
  });

  it('round-trips any words through the edit box without loss', () => {
    const words = [
      { english: 'peas, green', french: 'pois, verts' },
      { english: 'to run; to jog', french: 'courir; faire du jogging' },
      { english: 'cat', french: 'chat' },
    ];
    expect(parse(wordsToText(words))).toEqual(words);
  });
});

describe('registering as a teacher', () => {
  it('sends the acceptance and the teacher code to the server', async () => {
    const { registerAsTeacher } = require('../features/packs/teacherPackApi');
    let sent: any = null;
    (globalThis as any).fetch = jest.fn((_url: string, init: any) => {
      sent = JSON.parse(init.body);
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ isTeacher: true }) });
    });
    await registerAsTeacher(' ellie-prof ');
    expect(sent).toEqual({ action: 'register', acceptTerms: true, signupCode: 'ellie-prof' });
  });

  it('shows the server message when sign-up is closed', async () => {
    const { registerAsTeacher } = require('../features/packs/teacherPackApi');
    (globalThis as any).fetch = jest.fn(() =>
      Promise.resolve({ ok: false, status: 403, json: () => Promise.resolve({ error: 'Teacher sign-up is closed for now. Ask for access.' }) })
    );
    await expect(registerAsTeacher('ellie-prof')).rejects.toThrow('closed');
  });
});
