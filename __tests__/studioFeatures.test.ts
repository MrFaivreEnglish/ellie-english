import fs from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../lib/config', () => ({
  teacherFeaturesEnabled: true,
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
  builtInTeacherCode: '',
  studentAppUrl: 'https://example.github.io/ellie/',
}));
jest.mock('../features/account/accountStorage', () => ({
  getSupabaseClient: jest.fn(),
  getSignedInAccountAccessToken: jest.fn(() => Promise.resolve('teacher-token')),
  getSignedInAccountIdIfSignedIn: jest.fn(() => Promise.resolve(null)),
}));

import { parseDelimited, tableToWordText } from '../features/packs/wordTable';
import {
  clearDraftSnapshot,
  loadDraftSnapshot,
  preflightWarnings,
  saveDraftSnapshot,
} from '../features/packs/studioSafety';
import { buildPrintSheetHtml, makeQrDataUrl } from '../features/packs/teacherShare';
import {
  duplicateLesson,
  lessonWordGroups,
  moveChapter,
  moveItem,
  renameLevel,
  renumberChapters,
  type PackDraft,
  type TeacherChapter,
} from '../features/packs/teacherPackLogic';
import { studioDictionaries, translateStudio } from '../features/packs/studioText';
import { fillDailySeries, niceMax } from '../features/packs/historySeries';
import {
  deleteTeacher,
  fetchAdminTeachers,
  fetchOriginalHistory,
  fetchTeacherSpace,
  setTeacherSuspended,
} from '../features/packs/teacherPackApi';

const draft = (patch: Partial<PackDraft> = {}): PackDraft => ({
  name: 'Mr Dupont',
  welcome: '',
  showCredit: true,
  creditName: '',
  libraryIds: ['47'],
  lessons: [],
  chapters: [],
  hiddenGrammarTopics: [],
  hiddenGrammarLessons: [],
  ...patch,
});

const chapter = (id: string, level: string, title = id): TeacherChapter => ({ id, categoryTitle: level, title, url: 'https://x.y' });

describe('spreadsheet import', () => {
  it('reads comma, semicolon and tab files', () => {
    expect(tableToWordText('pea,pois\ncarrot,carotte')).toBe('pea\tpois\ncarrot\tcarotte');
    expect(tableToWordText('pea;pois\ncarrot;carotte')).toBe('pea\tpois\ncarrot\tcarotte');
    expect(tableToWordText('pea\tpois\ncarrot\tcarotte')).toBe('pea\tpois\ncarrot\tcarotte');
  });

  it('keeps commas inside quoted cells, quotes and line breaks', () => {
    expect(tableToWordText('"peas, green","pois, verts"\n"say ""hi""","dis ""salut"""')).toBe(
      'peas, green\tpois, verts\nsay "hi"\tdis "salut"'
    );
    expect(parseDelimited('a,"b\nc"\nd,e', ',')).toEqual([['a', 'b\nc'], ['d', 'e']]);
  });

  it('skips a header row in English or French, and a byte-order mark', () => {
    expect(tableToWordText('﻿English,French\npea,pois')).toBe('pea\tpois');
    expect(tableToWordText('Anglais;Français\npea;pois')).toBe('pea\tpois');
    // A first row that is real vocabulary is kept.
    expect(tableToWordText('word,mot\nreal,vrai').split('\n')).toEqual(['real\tvrai']);
    expect(tableToWordText('cat,chat\ndog,chien').split('\n')).toHaveLength(2);
  });

  it('ignores extra columns, blank lines and incomplete rows, and handles Windows line ends', () => {
    expect(tableToWordText('pea,pois,extra\r\n\r\nonlyone,\r\nleek,poireau\r\n')).toBe('pea\tpois\nleek\tpoireau');
  });

  it('returns nothing for a file with no usable rows', () => {
    expect(tableToWordText('')).toBe('');
    expect(tableToWordText('just one column\nanother')).toBe('');
  });
});

describe('checks before publishing', () => {
  it('has nothing to say about a complete Ellie', () => {
    expect(preflightWarnings(draft())).toEqual([]);
  });

  it('notices a missing name and an empty Ellie', () => {
    expect(preflightWarnings(draft({ name: '  ', libraryIds: [] })).map((w) => w.kind)).toEqual(['noName', 'empty']);
  });

  it('lists own lessons that have no card picture', () => {
    const warnings = preflightWarnings(
      draft({
        lessons: [
          { id: 'a', title: 'Veg', category: 'x', flashcards: [], thumbnailUrl: '' },
          { id: 'b', title: 'Fruit', category: 'x', flashcards: [], thumbnailUrl: 'https://x.y/t.webp' },
        ],
      })
    );
    expect(warnings).toEqual([{ kind: 'noPicture', titles: ['Veg'] }]);
  });

  it('notices a chapter that opens a lesson the Ellie no longer has', () => {
    const opens = (lessonId: string): TeacherChapter => ({
      ...chapter('c1', '6B', 'Unit 1'),
      appLinks: [{ target: 'vocabulary', lessonTitle: 'L', lessonId }],
    });
    expect(preflightWarnings(draft({ chapters: [opens('999')] }))).toEqual([{ kind: 'broken', titles: ['Unit 1'] }]);
    expect(preflightWarnings(draft({ chapters: [opens('47')] }))).toEqual([]);
  });
});

describe('draft autosave', () => {
  const store: Record<string, string> = {};
  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) => Promise.resolve(store[key] ?? null));
    jest.mocked(AsyncStorage.setItem).mockImplementation((key: string, value: string) => {
      store[key] = value;
      return Promise.resolve();
    });
    jest.mocked(AsyncStorage.removeItem).mockImplementation((key: string) => {
      delete store[key];
      return Promise.resolve();
    });
  });

  it('saves, loads and clears the unpublished changes of one Ellie', async () => {
    await saveDraftSnapshot('ABCD-23', 4, draft({ welcome: 'Hi' }));
    const loaded = await loadDraftSnapshot('ABCD-23');
    expect(loaded?.baseVersion).toBe(4);
    expect(loaded?.draft.welcome).toBe('Hi');
    expect(await loadDraftSnapshot('OTHER-1')).toBeNull();
    await clearDraftSnapshot('ABCD-23');
    expect(await loadDraftSnapshot('ABCD-23')).toBeNull();
  });

  it('ignores damaged saved data', async () => {
    store['@ellie_studio_draft_v1:ABCD-23'] = '{not json';
    expect(await loadDraftSnapshot('ABCD-23')).toBeNull();
    store['@ellie_studio_draft_v1:ABCD-23'] = JSON.stringify({ nope: true });
    expect(await loadDraftSnapshot('ABCD-23')).toBeNull();
  });
});

describe('sharing', () => {
  it('draws a real QR code', async () => {
    const url = await makeQrDataUrl('https://example.github.io/ellie/?teacher=ABCD-23');
    expect(url.startsWith('data:image/png;base64,')).toBe(true);
    expect(url.length).toBeGreaterThan(200);
  });

  it('builds the board sheet and escapes what a teacher typed', () => {
    const html = buildPrintSheetHtml({
      name: '<script>alert(1)</script> & "Co"',
      link: 'https://x.y/?teacher=ABCD-23&a="b"',
      code: 'ABCD-23',
      qr: 'data:image/png;base64,AAA',
      lang: 'fr',
      labels: { heading: 'Révisez avec Ellie', subtitle: 'Notre cours', scan: 'Scannez', codeIntro: 'Code :', alt: 'QR' },
    });
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('Révisez avec Ellie');
    expect(html).toContain('ABCD-23');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&quot;b&quot;');
    expect(html).not.toContain('class="credit"');
  });

  it('puts the Ellie credit at the foot of the board sheet when given', () => {
    const html = buildPrintSheetHtml({
      name: 'Mrs Martin',
      link: 'https://x.y/?teacher=ABCD-23',
      code: 'ABCD-23',
      qr: 'data:image/png;base64,AAA',
      labels: { heading: 'Revise', subtitle: 'Class', scan: 'Scan', codeIntro: 'Code:', alt: 'QR', credit: 'Ellie · created by Mr Faivre' },
    });
    expect(html).toContain('class="credit">Ellie · created by Mr Faivre</p>');
  });
});

describe('ordering', () => {
  it('moves items and stops at the ends', () => {
    expect(moveItem(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    const same = ['a', 'b'];
    expect(moveItem(same, 0, -1)).toBe(same);
    expect(moveItem(same, 1, 1)).toBe(same);
  });

  it('numbers chapters 1, 2, 3 inside each level', () => {
    const numbered = renumberChapters([chapter('a', '6B'), chapter('b', '5A'), chapter('c', '6B'), chapter('d', '5A')]);
    expect(numbered.map((item) => [item.id, item.position])).toEqual([['a', 1], ['b', 1], ['c', 2], ['d', 2]]);
  });

  it('moves a chapter only among the chapters of its own level', () => {
    const list = renumberChapters([chapter('a', '6B'), chapter('x', '5A'), chapter('b', '6B'), chapter('y', '5A')]);
    const moved = moveChapter(list, 'b', -1);
    expect(moved.map((item) => item.id)).toEqual(['b', 'x', 'a', 'y']);
    expect(moved.filter((item) => item.categoryTitle === '6B').map((item) => [item.id, item.position])).toEqual([['b', 1], ['a', 2]]);
    // The first chapter of a level cannot go up, the last cannot go down.
    expect(moveChapter(list, 'a', -1)).toBe(list);
    expect(moveChapter(list, 'b', 1)).toBe(list);
  });

  it('renames a level and keeps the order', () => {
    const list = renumberChapters([chapter('a', '6B'), chapter('b', '6B'), chapter('c', '5A')]);
    const renamed = renameLevel(list, '6B', '6C');
    expect(renamed.map((item) => [item.id, item.categoryTitle, item.position])).toEqual([['a', '6C', 1], ['b', '6C', 2], ['c', '5A', 1]]);
  });

  it('duplicates a lesson right after the original, as an independent copy', () => {
    const lessons = [
      { id: 'a', title: 'Veg', category: 'x', flashcards: [{ english: 'pea', french: 'pois' }], thumbnailUrl: 'https://x.y/t.webp' },
      { id: 'b', title: 'Fruit', category: 'x', flashcards: [] },
    ];
    const result = duplicateLesson(lessons, 'a', '(copie)', 1700000000000);
    expect(result.map((lesson) => lesson.title)).toEqual(['Veg', 'Veg (copie)', 'Fruit']);
    expect(result[1].id).not.toBe('a');
    expect(result[1].thumbnailUrl).toBe('https://x.y/t.webp');
    result[1].flashcards[0].english = 'changed';
    expect(lessons[0].flashcards[0].english).toBe('pea');
    expect(duplicateLesson(lessons, 'missing')).toBe(lessons);
  });

  it('groups a library lesson’s words the way the lesson shows them', () => {
    expect(lessonWordGroups({ flashcards: [{ english: 'a', french: 'b' }] })).toEqual([{ words: [{ english: 'a', french: 'b' }] }]);
    expect(lessonWordGroups({ flashcards: [{ category: 'Fruit', words: [{ english: 'a', french: 'b' }] }] })).toEqual([
      { category: 'Fruit', words: [{ english: 'a', french: 'b' }] },
    ]);
    expect(lessonWordGroups(null)).toEqual([]);
  });
});

describe('Studio text', () => {
  const en = studioDictionaries.en;
  const fr = studioDictionaries.fr;

  it('has every English text in French, and nothing extra', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });

  it('never leaves a French text empty or identical placeholders unfilled', () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join(',');
    Object.keys(en).forEach((key) => {
      expect(fr[key].trim().length).toBeGreaterThan(0);
      // The French sentence must use the same {values} as the English one.
      expect(placeholders(fr[key])).toBe(placeholders(en[key]));
    });
  });

  it('has both plural forms wherever one exists', () => {
    Object.keys(en).forEach((key) => {
      if (key.endsWith('_one')) expect(en[key.replace(/_one$/, '_other')]).toBeDefined();
      if (key.endsWith('_other')) expect(en[key.replace(/_other$/, '_one')]).toBeDefined();
    });
  });

  it('fills in values and picks singular or plural', () => {
    expect(translateStudio('en', 'words', { count: 1 })).toBe('1 word');
    expect(translateStudio('en', 'words', { count: 5 })).toBe('5 words');
    expect(translateStudio('fr', 'words', { count: 1 })).toBe('1 mot');
    expect(translateStudio('fr', 'words', { count: 0 })).toBe('0 mots');
    expect(translateStudio('fr', 'navLibraryHint', { count: 3, total: 66 })).toBe('3 sur 66 choisies');
    expect(translateStudio('en', 'signOutAs', { username: 'sam' })).toBe('Sign out (sam)');
  });

  it('only uses text keys that exist, in every Studio screen', () => {
    const files = [
      ...fs.readdirSync(path.join(__dirname, '../features/packs')).filter((name) => /^(Studio|TeacherSpace).*\.tsx$/.test(name)).map((name) => path.join(__dirname, '../features/packs', name)),
      path.join(__dirname, '../studio/StudioLogin.tsx'),
      path.join(__dirname, '../studio/StudioApp.tsx'),
    ];
    const baseKeys = new Set(Object.keys(en).map((key) => key.replace(/_(one|other)$/, '')));
    const missing: string[] = [];
    files.forEach((file) => {
      const source = fs.readFileSync(file, 'utf8');
      for (const match of source.matchAll(/\bt\('([A-Za-z0-9]+)'/g)) {
        if (!baseKeys.has(match[1])) missing.push(`${path.basename(file)}: ${match[1]}`);
      }
    });
    expect(missing).toEqual([]);
  });
});

describe('usage and admin calls', () => {
  const calls: { url: string; body: any }[] = [];
  const respond = (body: unknown) => {
    (globalThis as any).fetch = jest.fn((url: string, init: any) => {
      calls.push({ url, body: init?.body ? JSON.parse(init.body) : null });
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
    });
  };
  beforeEach(() => {
    calls.length = 0;
  });

  it('reads usage numbers, admin and paused flags', async () => {
    respond({
      isTeacher: true,
      isAdmin: true,
      suspended: false,
      packs: [],
      stats: [{ day: '2026-10-04', opens: 3 }, { day: '2026-10-05', opens: '5' }, { nope: 1 }],
    });
    const space = await fetchTeacherSpace();
    expect(space.isAdmin).toBe(true);
    expect(space.stats).toEqual([{ day: '2026-10-04', opens: 3 }, { day: '2026-10-05', opens: 5 }]);
  });

  it('treats a paused teacher as locked out', async () => {
    respond({ isTeacher: false, isAdmin: false, suspended: true, packs: [], stats: [] });
    expect(await fetchTeacherSpace()).toMatchObject({ isTeacher: false, suspended: true });
  });

  it('still understands an older server answer', async () => {
    respond({ isTeacher: true, packs: [] });
    expect(await fetchTeacherSpace()).toMatchObject({ isAdmin: false, suspended: false, stats: [] });
  });

  it('reads the connection history, with and without the account split', async () => {
    respond({ days: [{ day: '2026-10-05', opens: '9', accounts: 20 }, { day: '2026-10-04', opens: 3 }, { nope: 1 }] });
    expect(await fetchOriginalHistory()).toEqual([
      { day: '2026-10-05', opens: 9, accounts: 9 },
      { day: '2026-10-04', opens: 3 },
    ]);
    expect(calls.map((call) => call.body)).toEqual([{ action: 'admin-original-history' }]);
  });

  it('explains an out-of-date server instead of blaming a teacher', async () => {
    for (const error of ['Unknown teacher.', 'Unknown action.']) {
      (globalThis as any).fetch = jest.fn(() => Promise.resolve({ ok: false, status: 400, json: () => Promise.resolve({ error }) }));
      await expect(fetchOriginalHistory()).rejects.toThrow(/Redeploy the class-packs function/);
    }
    (globalThis as any).fetch = jest.fn(() => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({ error: 'Could not load the history.' }) }));
    await expect(fetchOriginalHistory()).rejects.toThrow('Could not load the history.');
  });

  it('sends the three owner actions', async () => {
    respond({ teachers: [{ userId: 'u1', username: 'sam' }], ok: true });
    expect(await fetchAdminTeachers()).toHaveLength(1);
    await setTeacherSuspended('u1', true);
    await deleteTeacher('u1');
    expect(calls.map((call) => call.body)).toEqual([
      { action: 'admin-list' },
      { action: 'admin-set-suspended', userId: 'u1', suspended: true },
      { action: 'admin-delete-teacher', userId: 'u1' },
    ]);
  });
});

describe('connection history series', () => {
  const today = new Date('2026-10-19T15:00:00Z');

  it('fills the days nobody opened Ellie with zeros, oldest first, ending today', () => {
    const series = fillDailySeries([{ day: '2026-10-17', opens: 5, accounts: 2 }, { day: '2026-10-19', opens: 1 }], 4, today);
    expect(series).toEqual([
      { day: '2026-10-16', opens: 0, accounts: 0 },
      { day: '2026-10-17', opens: 5, accounts: 2 },
      { day: '2026-10-18', opens: 0, accounts: 0 },
      { day: '2026-10-19', opens: 1, accounts: 0 },
    ]);
  });

  it('keeps plain totals when there is no account split, and "all" starts at the first day on record', () => {
    const series = fillDailySeries([{ day: '2026-10-17', opens: 5 }], 'all', today);
    expect(series.map((day) => day.day)).toEqual(['2026-10-17', '2026-10-18', '2026-10-19']);
    expect(series.every((day) => day.accounts === undefined)).toBe(true);
  });

  it('rounds the top of the scale to 1, 2 or 5 times a power of ten', () => {
    expect([0, 1, 3, 7, 12, 54, 120, 600].map(niceMax)).toEqual([1, 1, 5, 10, 20, 100, 200, 1000]);
  });
});

describe('counting Ellie openings', () => {
  const store: Record<string, string> = {};
  const posts: any[] = [];

  const load = () => {
    let storage!: typeof import('../features/packs/packStorage');
    jest.isolateModules(() => {
      storage = require('../features/packs/packStorage');
    });
    return storage;
  };

  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    posts.length = 0;
    jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) => Promise.resolve(store[key] ?? null));
    jest.mocked(AsyncStorage.setItem).mockImplementation((key: string, value: string) => {
      store[key] = value;
      return Promise.resolve();
    });
    jest.mocked(AsyncStorage.removeItem).mockImplementation((key: string) => {
      delete store[key];
      return Promise.resolve();
    });
    (globalThis as any).fetch = jest.fn((url: string, init: any) => {
      if (url.includes('record_pack_open')) posts.push(JSON.parse(init.body));
      return Promise.resolve({ ok: true, json: () => Promise.resolve(null) });
    });
  });

  it('counts nothing for the default Ellie', async () => {
    await load().recordPackOpenOncePerDay(new Date('2026-10-05T10:00:00Z'));
    expect(posts).toEqual([]);
  });

  it('counts one opening per device per day, sending only the code', async () => {
    store['@ellie_active_pack_code_v1'] = 'ABCD-23';
    const storage = load();
    await storage.recordPackOpenOncePerDay(new Date('2026-10-05T10:00:00Z'));
    await storage.recordPackOpenOncePerDay(new Date('2026-10-05T18:00:00Z'));
    expect(posts).toEqual([{ p_code: 'ABCD-23' }]);
    await storage.recordPackOpenOncePerDay(new Date('2026-10-06T08:00:00Z'));
    expect(posts).toHaveLength(2);
  });

  it('tries again later if the count could not be sent', async () => {
    store['@ellie_active_pack_code_v1'] = 'ABCD-23';
    (globalThis as any).fetch = jest.fn(() => Promise.reject(new Error('offline')));
    const storage = load();
    await storage.recordPackOpenOncePerDay(new Date('2026-10-05T10:00:00Z'));
    expect(store['@ellie_pack_open_day_v1']).toBeUndefined();
  });

  it('counts again after switching to another Ellie the same day', async () => {
    store['@ellie_active_pack_code_v1'] = 'ABCD-23';
    const storage = load();
    await storage.recordPackOpenOncePerDay(new Date('2026-10-05T10:00:00Z'));
    store['@ellie_active_pack_code_v1'] = 'WXYZ-98';
    const other = load();
    await other.recordPackOpenOncePerDay(new Date('2026-10-05T11:00:00Z'));
    expect(posts.map((post) => post.p_code)).toEqual(['ABCD-23', 'WXYZ-98']);
  });
});

describe('server function', () => {
  it('is valid TypeScript syntax', () => {
    const ts = require('typescript');
    const source = fs.readFileSync(path.join(__dirname, '../supabase/functions/class-packs/index.ts'), 'utf8');
    const result = ts.transpileModule(source, { reportDiagnostics: true, compilerOptions: { target: 'ES2022', module: 'ESNext' } });
    expect(result.diagnostics.map((diagnostic: any) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))).toEqual([]);
  });
});

describe('chapter numbering in the original Ellie', () => {
  const {
    APPENDED_BASE,
    isPinnedChapter,
    renumberChapters: renumber,
    moveChapter: move,
    renameLevel: rename,
  } = require('../features/packs/teacherPackLogic');

  const ch = (id: string, level: string, position?: number): TeacherChapter => ({
    id,
    categoryTitle: level,
    title: id,
    url: 'https://x.y',
    ...(position === undefined ? {} : { position }),
  });

  it('puts new chapters at the end of their level, in the order they were added', () => {
    const result = renumber([ch('a', '6e'), ch('b', '6e'), ch('c', '5e')], 'append');
    expect(result.map((item: TeacherChapter) => [item.id, item.position])).toEqual([
      ['a', APPENDED_BASE],
      ['b', APPENDED_BASE + 1],
      ['c', APPENDED_BASE],
    ]);
  });

  it('never touches a chapter pinned among the built-in ones', () => {
    const list = [ch('pinned', '6e', 3), ch('a', '6e'), ch('b', '6e')];
    const result = renumber(list, 'append');
    expect(result[0]).toBe(list[0]);
    expect(isPinnedChapter(result[0])).toBe(true);
    expect(result.slice(1).map((item: TeacherChapter) => item.position)).toEqual([APPENDED_BASE, APPENDED_BASE + 1]);
  });

  it('moves added chapters among themselves, and renumbers only those', () => {
    const list = renumber([ch('pinned', '6e', 2), ch('a', '6e'), ch('b', '6e')], 'append');
    const moved = move(list, 'b', -1, 'append');
    expect(moved.map((item: TeacherChapter) => item.id)).toEqual(['pinned', 'b', 'a']);
    expect(moved.map((item: TeacherChapter) => item.position)).toEqual([2, APPENDED_BASE, APPENDED_BASE + 1]);
  });

  it('keeps a renamed level in the same order', () => {
    const list = renumber([ch('a', '6e'), ch('b', '6e')], 'append');
    expect(rename(list, '6e', '6e bis', 'append').map((item: TeacherChapter) => [item.categoryTitle, item.position])).toEqual([
      ['6e bis', APPENDED_BASE],
      ['6e bis', APPENDED_BASE + 1],
    ]);
  });

  it('keeps a teacher Ellie numbered 1, 2, 3 as before', () => {
    expect(renumber([ch('a', '6B'), ch('b', '6B')]).map((item: TeacherChapter) => item.position)).toEqual([1, 2]);
  });
});

describe('editing the original Ellie', () => {
  const calls: { url: string; body: any }[] = [];
  const respond = (body: unknown) => {
    (globalThis as any).fetch = jest.fn((url: string, init: any) => {
      calls.push({ url, body: init?.body ? JSON.parse(init.body) : null });
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
    });
  };
  beforeEach(() => {
    calls.length = 0;
  });

  const existing = {
    version: 7,
    publishedAt: '2026-09-01T00:00:00Z',
    customVocabularyLessons: [
      { id: 'custom-1', title: 'Old lesson', description: 'About food', category: 'Food', imageUrl: 'https://x.y/i.webp', flashcards: [{ english: 'pea', french: 'pois' }], createdAt: '2026-01-01T00:00:00Z' },
    ],
    customChapters: [
      { id: 'c1', categoryTitle: '6e', categoryIcon: '❤️', categoryColor: '#ee9cb0', title: 'Chapter 9', url: '', appLink: { target: 'grammar', lessonTitle: 'Le verbe BE' }, position: 4, createdAt: '2026-01-02T00:00:00Z' },
    ],
  };

  it('reads what is already published, even before anything was', async () => {
    const { fetchLiveContent } = require('../features/packs/teacherPackApi');
    respond({ version: 0, publishedAt: '', customVocabularyLessons: [], customChapters: [] });
    expect(await fetchLiveContent()).toEqual({
      version: 0,
      publishedAt: '',
      lessons: [],
      chapters: [],
      grammarLessons: [],
      edits: { chapters: {}, vocabulary: {}, grammar: {} },
      stats: [],
    });
    expect(calls[0].body).toEqual({ action: 'admin-live-get' });
  });

  it('reads the openings of the original Ellie that come with it', async () => {
    const { fetchLiveContent } = require('../features/packs/teacherPackApi');
    respond({ version: 1, publishedAt: '', customVocabularyLessons: [], customChapters: [], stats: [{ day: '2026-10-06', opens: 4, accounts: 3 }, { day: '2026-10-07', opens: '9', accounts: 20 }, { day: '2026-10-08', opens: 2 }] });
    expect((await fetchLiveContent()).stats).toEqual([
      { day: '2026-10-06', opens: 4, accounts: 3 },
      { day: '2026-10-07', opens: 9, accounts: 9 },
      { day: '2026-10-08', opens: 2 },
    ]);
  });

  it('reads the owner’s edits and grammar lessons, and sends them back when publishing', async () => {
    const { fetchLiveContent, publishLiveContent } = require('../features/packs/teacherPackApi');
    respond({
      version: 3,
      publishedAt: '',
      customVocabularyLessons: [],
      customChapters: [],
      customGrammarLessons: [
        { id: 'gram-1', title: 'Can', level: '🌿 Developing', topic: 'Modals', reorder: true, cards: [{ paragraph: 'p' }], exercises: [{ question: 'A ___ b.', answer: 'c' }], translateExercises: [] },
        { id: 'broken' },
      ],
      chapterEdits: { '6e::Chapter 1': { hidden: true, title: ' New ' } },
      lessonEdits: { vocabulary: { '31': { difficulty: 3, junk: true } }, grammar: { '1': { hidden: true } } },
    });
    const content = await fetchLiveContent();
    expect(content.grammarLessons.map((lesson: any) => lesson.id)).toEqual(['gram-1']);
    expect(content.edits).toEqual({
      chapters: { '6e::Chapter 1': { hidden: true, title: 'New' } },
      vocabulary: { '31': { difficulty: 3 } },
      grammar: { '1': { hidden: true } },
    });

    respond({ version: 4, publishedAt: '2026-10-08T00:00:00Z' });
    await publishLiveContent({ baseVersion: 3, lessons: [], chapters: [], grammarLessons: content.grammarLessons, edits: content.edits });
    const body = calls[calls.length - 1].body;
    expect(body.action).toBe('admin-live-publish');
    expect(body.customGrammarLessons).toHaveLength(1);
    expect(body.chapterEdits).toEqual(content.edits.chapters);
    expect(body.lessonEdits).toEqual({ vocabulary: content.edits.vocabulary, grammar: content.edits.grammar });
  });

  it('sends no edits when it has none to send (an older Studio keeps what is stored)', async () => {
    const { publishLiveContent } = require('../features/packs/teacherPackApi');
    respond({ version: 5, publishedAt: '' });
    await publishLiveContent({ baseVersion: 4, lessons: [], chapters: [] });
    const body = calls[calls.length - 1].body;
    expect('customGrammarLessons' in body).toBe(false);
    expect('chapterEdits' in body).toBe(false);
    expect('lessonEdits' in body).toBe(false);
  });

  it('writes existing lessons and chapters back without losing anything', async () => {
    const { fetchLiveContent, publishLiveContent } = require('../features/packs/teacherPackApi');
    respond(existing);
    const content = await fetchLiveContent();
    expect(content.version).toBe(7);
    expect(content.lessons[0]).toMatchObject({ id: 'custom-1', description: 'About food', category: 'Food' });
    expect(content.chapters[0]).toMatchObject({
      categoryIcon: '❤️',
      categoryColor: '#ee9cb0',
      position: 4,
      // The older single link is read as a list of one.
      appLinks: [{ target: 'grammar', lessonTitle: 'Le verbe BE' }],
    });

    respond({ version: 8, publishedAt: 'now' });
    const result = await publishLiveContent({ baseVersion: content.version, lessons: content.lessons, chapters: content.chapters });
    expect(result).toEqual({ version: 8, publishedAt: 'now' });
    const sent = calls[calls.length - 1].body;
    expect(sent.action).toBe('admin-live-publish');
    expect(sent.baseVersion).toBe(7);
    expect(sent.customVocabularyLessons[0]).toMatchObject({
      id: 'custom-1',
      description: 'About food',
      category: 'Food',
      imageUrl: 'https://x.y/i.webp',
      createdAt: '2026-01-01T00:00:00Z',
    });
    expect(sent.customChapters[0]).toMatchObject({ categoryIcon: '❤️', categoryColor: '#ee9cb0', position: 4, appLinks: [{ target: 'grammar' }] });
    expect(sent.customChapters[0].appLink).toBeUndefined();
  });

  it('does not flag a chapter that opens a grammar lesson as broken', () => {
    const warnings = preflightWarnings(
      draft({ libraryIds: [], lessons: [{ id: 'a', title: 'T', category: 'x', flashcards: [], thumbnailUrl: 'https://x.y/t.webp' }], chapters: [
        { id: 'c', categoryTitle: '6e', title: 'G', url: '', appLinks: [{ target: 'grammar', lessonTitle: 'Le verbe BE' }] },
      ] })
    );
    expect(warnings).toEqual([]);
  });
});

describe('chapters with several linked lessons', () => {
  const calls: any[] = [];
  const respond = (body: unknown) => {
    (globalThis as any).fetch = jest.fn((_url: string, init: any) => {
      calls.push(init?.body ? JSON.parse(init.body) : null);
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
    });
  };

  it('reads a list of linked lessons, and an older single link as a list of one', async () => {
    const { fetchTeacherSpace: fetchSpace } = require('../features/packs/teacherPackApi');
    respond({
      isTeacher: true,
      packs: [{
        code: 'A', name: 'n', version: 2, publishedAt: 'x',
        payload: {
          customChapters: [
            { id: 'c1', categoryTitle: '6B', title: 'New', url: 'https://x.y', appLinks: [
              { target: 'vocabulary', lessonTitle: 'Colours', lessonId: '47' },
              { target: 'grammar', lessonTitle: 'Le verbe BE', lessonId: '43' },
              { target: 'nonsense', lessonTitle: 'x' },
            ] },
            { id: 'c2', categoryTitle: '6B', title: 'Old', url: '', appLink: { target: 'vocabulary', lessonTitle: 'Colours', lessonId: '47' } },
          ],
        },
      }],
    });
    const space = await fetchSpace();
    expect(space.packs[0].chapters[0].appLinks).toEqual([
      { target: 'vocabulary', lessonTitle: 'Colours', lessonId: '47' },
      { target: 'grammar', lessonTitle: 'Le verbe BE', lessonId: '43' },
    ]);
    expect(space.packs[0].chapters[1].appLinks).toEqual([{ target: 'vocabulary', lessonTitle: 'Colours', lessonId: '47' }]);
    expect(space.packs[0].chapters[1]).not.toHaveProperty('appLink');
  });

  it('shows the lesson links of a chapter on the student chapter card, next to its web page', () => {
    const { mergeCustomChapters } = require('../features/lessons/chapterContent');
    const { normalizeCustomChapter } = require('../features/lessons/customChapterStorage');
    const chapter = normalizeCustomChapter({
      id: 'c1', categoryTitle: '6B', title: 'Unit 1', url: 'https://digipad.app/p/1',
      appLinks: [
        { target: 'vocabulary', lessonTitle: 'Colours', lessonId: '47' },
        { target: 'grammar', lessonTitle: 'Le verbe BE', lessonId: '43' },
        { target: 'vocabulary', lessonTitle: 'Colours', lessonId: '47' },
      ],
    });
    expect(chapter.appLinks).toHaveLength(2);
    const [category] = mergeCustomChapters([], [chapter]);
    const lesson = category.lessons[0];
    expect(lesson.url).toBe('https://digipad.app/p/1');
    expect(lesson.liveAppLink).toBeUndefined();
    expect(lesson.appLinks).toEqual([
      { label: 'Colours', target: 'vocabulary', lessonTitle: 'Colours', lessonId: '47' },
      { label: 'Le verbe BE', target: 'grammar', lessonTitle: 'Le verbe BE', lessonId: '43' },
    ]);
  });

  it('still understands chapters saved with a single link', () => {
    const { mergeCustomChapters } = require('../features/lessons/chapterContent');
    const { normalizeCustomChapter } = require('../features/lessons/customChapterStorage');
    const chapter = normalizeCustomChapter({
      id: 'c1', categoryTitle: '6e', title: 'Old', url: '', appLink: { target: 'grammar', lessonTitle: 'Le verbe BE' },
    });
    const [category] = mergeCustomChapters([], [chapter]);
    expect(category.lessons[0].liveAppLink).toMatchObject({ target: 'grammar', lessonTitle: 'Le verbe BE' });
    expect(category.lessons[0].appLinks).toBeUndefined();
  });

  it('drops a chapter with neither a web page nor a lesson', () => {
    const { normalizeCustomChapter } = require('../features/lessons/customChapterStorage');
    expect(normalizeCustomChapter({ id: 'c', categoryTitle: '6B', title: 'Empty', url: '' })).toBeNull();
    expect(normalizeCustomChapter({ id: 'c', categoryTitle: '6B', title: 'Only lessons', url: '', appLinks: [{ target: 'grammar', lessonTitle: 'x' }] })).not.toBeNull();
  });
});

describe('credit badge on a teacher’s own lessons', () => {
  const { getLessonCredit } = require('../features/vocabulary/lessonCredit');

  it('keeps Mr Faivre’s badge on lessons that carry no credit', () => {
    expect(getLessonCredit({ title: 'Colours' })).toEqual({ show: true, label: undefined });
    expect(getLessonCredit(null)).toEqual({ show: true, label: undefined });
  });

  it('shows the teacher’s name on the teacher’s lessons', () => {
    expect(getLessonCredit({ creditName: ' Mrs Martin ' })).toEqual({ show: true, label: 'Mrs Martin' });
  });

  it('hides the badge when the teacher turned it off', () => {
    expect(getLessonCredit({ creditName: '' })).toEqual({ show: false, label: undefined });
    expect(getLessonCredit({ creditName: '   ' })).toEqual({ show: false, label: undefined });
  });

  it('is sent with the pack and read back, on by default for older packs', async () => {
    const calls: any[] = [];
    (globalThis as any).fetch = jest.fn((_url: string, init: any) => {
      calls.push(init?.body ? JSON.parse(init.body) : null);
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ isTeacher: true, packs: [{ code: 'A', name: 'n', version: 1, publishedAt: '', payload: {} }, { code: 'B', name: 'm', version: 1, publishedAt: '', payload: { settings: { showCredit: false, creditName: 'Mrs M' } } }] }),
      });
    });
    const { fetchTeacherSpace: fetchSpace, publishTeacherPack: publish } = require('../features/packs/teacherPackApi');
    const space = await fetchSpace();
    expect(space.packs[0]).toMatchObject({ showCredit: true, creditName: '' });
    expect(space.packs[1]).toMatchObject({ showCredit: false, creditName: 'Mrs M' });
    await publish({ ...draft({ showCredit: false, creditName: 'Mrs M' }), code: 'A' });
    expect(calls[calls.length - 1]).toMatchObject({ showCredit: false, creditName: 'Mrs M' });
  });

  it('counts a changed credit as an unpublished change', () => {
    const { sameContent: same } = require('../features/packs/teacherPackLogic');
    expect(same(draft(), draft({ showCredit: false }))).toBe(false);
    expect(same(draft(), draft({ creditName: 'Mrs M' }))).toBe(false);
  });
});

describe('switching single grammar lessons off', () => {
  const { filterGrammarCategories: filterGrammar, flattenGrammarLessons: flattenGrammar } = require('../features/packs/packLibrary');
  const levels = [
    { group: 'a', subcategories: [
      { title: 'Futur', lessons: [{ id: '1', title: 'Will' }, { id: '2', title: 'Going to' }] },
      { title: 'Modaux', lessons: [{ id: '3', title: 'Can' }] },
    ] },
    { group: 'b', subcategories: [{ title: 'Conditions', lessons: [{ id: '4', title: 'If 1' }, { id: '5', title: 'If 2' }] }] },
  ];

  it('shows everything when nothing is off (the original Ellie)', () => {
    expect(filterGrammar(levels, [], [])).toBe(levels);
    expect(filterGrammar(levels, [])).toBe(levels);
  });

  it('removes one lesson and keeps the rest of its topic', () => {
    const visible = filterGrammar(levels, [], ['2']);
    expect(flattenGrammar(visible).map((lesson: any) => lesson.title)).toEqual(['Will', 'Can', 'If 1', 'If 2']);
    expect(visible[0].subcategories[0].lessons).toHaveLength(1);
  });

  it('drops a topic whose lessons are all off, and a level left empty', () => {
    const visible = filterGrammar(levels, [], ['4', '5']);
    expect(visible.map((level: any) => level.group)).toEqual(['a']);
  });

  it('combines a whole topic off with single lessons off elsewhere', () => {
    const visible = filterGrammar(levels, ['Modaux'], ['1']);
    expect(flattenGrammar(visible).map((lesson: any) => lesson.title)).toEqual(['Going to', 'If 1', 'If 2']);
  });

  it('does not change the lists it was given', () => {
    filterGrammar(levels, ['Modaux'], ['1']);
    expect(levels[0].subcategories[0].lessons).toHaveLength(2);
  });

  it('matches the real grammar registry: every lesson has an id, so each can be switched off', () => {
    const { grammarCategories } = require('../content/lessons/grammarRegistry');
    const lessons = grammarCategories.flatMap((level: any) => level.subcategories.flatMap((sub: any) => sub.lessons));
    expect(lessons.length).toBeGreaterThan(30);
    expect(lessons.filter((lesson: any) => !lesson.id)).toEqual([]);
    const firstLesson = lessons[0];
    const visible = filterGrammar(grammarCategories, [], [String(firstLesson.id)]);
    const stillThere = flattenGrammar(visible).filter((lesson: any) => String(lesson.id) === String(firstLesson.id));
    expect(stillThere).toEqual([]);
  });

  it('is sent with the pack and read back (older packs read as nothing off)', async () => {
    const sent: any[] = [];
    (globalThis as any).fetch = jest.fn((_url: string, init: any) => {
      sent.push(init?.body ? JSON.parse(init.body) : null);
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ isTeacher: true, packs: [
          { code: 'A', name: 'n', version: 1, publishedAt: '', payload: {} },
          { code: 'B', name: 'm', version: 1, publishedAt: '', payload: { settings: { hiddenGrammarLessons: ['43', 7] } } },
        ] }),
      });
    });
    const { fetchTeacherSpace: fetchSpace, publishTeacherPack: publish } = require('../features/packs/teacherPackApi');
    const space = await fetchSpace();
    expect(space.packs[0].hiddenGrammarLessons).toEqual([]);
    expect(space.packs[1].hiddenGrammarLessons).toEqual(['43']);
    await publish({ ...draft({ hiddenGrammarLessons: ['43', '44'] }), code: 'A' });
    expect(sent[sent.length - 1].hiddenGrammarLessons).toEqual(['43', '44']);
  });

  it('counts a changed list as an unpublished change', () => {
    const { sameContent: same } = require('../features/packs/teacherPackLogic');
    expect(same(draft(), draft({ hiddenGrammarLessons: ['43'] }))).toBe(false);
    expect(same(draft({ hiddenGrammarLessons: ['1', '2'] }), draft({ hiddenGrammarLessons: ['2', '1'] }))).toBe(true);
  });
});

describe('owner lessons: in the app or live only', () => {
  const { lessonAppStatus, withoutLessonsInApp } = require('../features/packs/teacherPackLogic');
  const lesson = (id: string, english = 'cat') => ({
    id,
    title: 'Pets',
    category: 'Animals',
    description: '',
    flashcards: [{ english, french: 'chat' }],
  });

  it('says live only when the app has no lesson with that id', () => {
    expect(lessonAppStatus(lesson('pack-1'), [])).toBe('liveOnly');
    expect(lessonAppStatus(lesson('pack-1'), [lesson('pack-2')])).toBe('liveOnly');
  });

  it('says in the app when the words and details match, ignoring spacing and case of nothing but whitespace', () => {
    expect(lessonAppStatus({ ...lesson('pack-1'), title: ' Pets ' }, [lesson('pack-1')])).toBe('inApp');
  });

  it('says changed when the lesson was edited after it went into the app', () => {
    expect(lessonAppStatus(lesson('pack-1', 'dog'), [lesson('pack-1')])).toBe('changed');
  });

  it('clears only the lessons that are identical in the app', () => {
    const result = withoutLessonsInApp([lesson('pack-1'), lesson('pack-2'), lesson('pack-3', 'dog')], [lesson('pack-1'), lesson('pack-3')]);
    expect(result.lessons.map((item: any) => item.id)).toEqual(['pack-2', 'pack-3']);
    expect(result.removed).toBe(1);
  });
});

describe('owner lessons with groups and a rating', () => {
  const { lessonAppStatus } = require('../features/packs/teacherPackLogic');
  const studio = {
    id: 'pack-1',
    title: 'Holidays',
    category: 'Travel',
    description: '',
    difficulty: 2,
    flashcards: [
      { english: 'to sing', french: 'chanter', group: 'Hobbies' },
      { english: 'to swim', french: 'nager', group: 'On holidays' },
      { english: 'to dance', french: 'danser', group: 'Hobbies' },
    ],
  };
  // What a promoted file holds: titled groups.
  const promoted = {
    id: 'pack-1',
    title: 'Holidays',
    category: 'Travel',
    description: '',
    difficulty: 2,
    flashcards: [
      { category: 'Hobbies', words: [{ english: 'to sing', french: 'chanter' }, { english: 'to dance', french: 'danser' }] },
      { category: 'On holidays', words: [{ english: 'to swim', french: 'nager' }] },
    ],
  };

  it('sees a Studio lesson with groups as in the app when the promoted file holds the same groups', () => {
    expect(lessonAppStatus(studio, [promoted])).toBe('inApp');
  });

  it('sees a change of rating or of group as an edit', () => {
    expect(lessonAppStatus({ ...studio, difficulty: 3 }, [promoted])).toBe('changed');
    expect(lessonAppStatus({ ...studio, flashcards: studio.flashcards.map((word) => ({ ...word, group: 'Other group' })) }, [promoted])).toBe('changed');
  });
});

describe('counting openings of the original Ellie', () => {
  const store: Record<string, string> = {};
  const calls: string[] = [];

  const load = () => {
    let storage!: typeof import('../features/packs/packStorage');
    jest.isolateModules(() => {
      storage = require('../features/packs/packStorage');
    });
    return storage;
  };

  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    calls.length = 0;
    jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) => Promise.resolve(store[key] ?? null));
    jest.mocked(AsyncStorage.setItem).mockImplementation((key: string, value: string) => {
      store[key] = value;
      return Promise.resolve();
    });
    (globalThis as any).fetch = jest.fn((url: string) => {
      calls.push(url);
      return Promise.resolve({ ok: true, json: () => Promise.resolve(null) });
    });
  });

  it('counts one opening per device per day, sending nothing about the device', async () => {
    const storage = load();
    await storage.recordOriginalOpenOncePerDay(new Date('2026-10-07T10:00:00Z'));
    await storage.recordOriginalOpenOncePerDay(new Date('2026-10-07T18:00:00Z'));
    expect(calls.filter((url) => url.includes('record_original_open'))).toHaveLength(1);
    await storage.recordOriginalOpenOncePerDay(new Date('2026-10-08T08:00:00Z'));
    expect(calls.filter((url) => url.includes('record_original_open'))).toHaveLength(2);
    expect((globalThis as any).fetch.mock.calls[0][1].body).toBe('{"p_account":false}');
  });

  it('only says whether the device has an account, never which one', async () => {
    const storage = load();
    jest.mocked(require('../features/account/accountStorage').getSignedInAccountIdIfSignedIn).mockResolvedValueOnce('user-123');
    await storage.recordOriginalOpenOncePerDay(new Date('2026-10-07T10:00:00Z'));
    expect((globalThis as any).fetch.mock.calls[0][1].body).toBe('{"p_account":true}');
  });

  it('leaves a teacher’s class to its own counter', async () => {
    store['@ellie_active_pack_code_v1'] = 'ABCD-23';
    await load().recordOriginalOpenOncePerDay(new Date('2026-10-07T10:00:00Z'));
    expect(calls).toEqual([]);
  });

  it('tries again later if the count could not be sent', async () => {
    (globalThis as any).fetch = jest.fn(() => Promise.reject(new Error('offline')));
    await load().recordOriginalOpenOncePerDay(new Date('2026-10-07T10:00:00Z'));
    expect(store['@ellie_original_open_day_v1']).toBeUndefined();
  });
});
