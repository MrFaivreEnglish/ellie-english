import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../lib/config', () => ({
  teacherFeaturesEnabled: true,
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

import { filterCategoriesByLibrary, filterLessonsByLibrary } from '../features/packs/packLibrary';

describe('library filter', () => {
  const lessons = [{ id: '1' }, { id: 2 }, { id: '3' }, {}];
  const categories = [
    { title: 'A', lessons: [{ id: '1' }, { id: '2' }] },
    { title: 'B', lessons: [{ id: '3' }] },
  ];

  it('keeps everything when no class filter is set (default Ellie)', () => {
    expect(filterLessonsByLibrary(lessons, null)).toBe(lessons);
    expect(filterCategoriesByLibrary(categories, null)).toBe(categories);
  });

  it('keeps only picked lessons, matching numeric ids as strings', () => {
    expect(filterLessonsByLibrary(lessons, ['2', '3'])).toEqual([{ id: 2 }, { id: '3' }]);
  });

  it('drops categories left empty', () => {
    expect(filterCategoriesByLibrary(categories, ['3'])).toEqual([{ title: 'B', lessons: [{ id: '3' }] }]);
  });

  it('shows nothing from the library for an empty pick, not everything', () => {
    expect(filterCategoriesByLibrary(categories, [])).toEqual([]);
  });
});

describe('joining a class', () => {
  const store: Record<string, string> = {};
  const livePayload = {
    version: 4,
    published_at: '2026-10-01T00:00:00Z',
    payload: {
      chapterLinkOverrides: [],
      customChapters: [],
      customVocabularyLessons: [{ id: 'mine' }],
      libraryVocabIds: ['47'],
      settings: { welcome: 'Welcome 6A', hiddenGrammarTopics: ['Futur'], hiddenGrammarLessons: ['43'] },
    },
  };
  const calls: string[] = [];

  const loadModules = () => {
    let modules!: {
      packStorage: typeof import('../features/packs/packStorage');
      live: typeof import('../features/lessons/liveContentStorage');
    };
    jest.isolateModules(() => {
      modules = {
        packStorage: require('../features/packs/packStorage'),
        live: require('../features/lessons/liveContentStorage'),
      };
    });
    return modules;
  };

  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    calls.length = 0;
    jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) => Promise.resolve(store[key] ?? null));
    jest.mocked(AsyncStorage.setItem).mockImplementation((key: string, value: string) => {
      store[key] = value;
      return Promise.resolve();
    });
    jest.mocked(AsyncStorage.removeItem).mockImplementation((key: string) => {
      delete store[key];
      return Promise.resolve();
    });
    (globalThis as any).fetch = jest.fn((url: string, init?: any) => {
      calls.push(url);
      if (url.includes('/rpc/get_class_pack')) {
        const wanted = JSON.parse(init.body).p_code;
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(wanted === 'FAIV-42' ? { code: wanted, name: 'Class 6A', ...livePayload } : null),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([{ version: 1, published_at: 'x', payload: { customVocabularyLessons: [{ id: 'default' }] } }]) });
    });
  });

  it('rejects an unknown code without changing anything', async () => {
    const { packStorage } = loadModules();
    expect(await packStorage.joinClass('NOPE-1')).toEqual({ ok: false, reason: 'not-found' });
    expect(await packStorage.getActivePack()).toBeNull();
    expect(await packStorage.getActiveLibraryVocabIds()).toBeNull();
  });

  it('never shows a class a lesson the owner keeps for the original Ellie, even if the teacher picked it', async () => {
    const original = (globalThis as any).fetch;
    (globalThis as any).fetch = jest.fn((url: string, init?: any) =>
      url.includes('published_admin_content') && url.endsWith('select=payload')
        ? Promise.resolve({ ok: true, json: () => Promise.resolve([{ payload: { lessonEdits: { vocabulary: { '47': { ownerOnly: true } }, grammar: {} } } }]) })
        : original(url, init)
    );
    const { packStorage } = loadModules();
    await packStorage.joinClass('FAIV-42');
    expect(await packStorage.getActiveLibraryVocabIds()).toEqual([]);
  });

  it('rejects an empty code', async () => {
    const { packStorage } = loadModules();
    expect(await packStorage.joinClass('   ')).toEqual({ ok: false, reason: 'empty' });
  });

  it('reports a network failure', async () => {
    (globalThis as any).fetch = jest.fn(() => Promise.reject(new Error('offline')));
    const { packStorage } = loadModules();
    expect(await packStorage.joinClass('FAIV-42')).toEqual({ ok: false, reason: 'network' });
  });

  it('joins with a lowercase code and serves the pack content, not the default', async () => {
    const { packStorage, live } = loadModules();
    const result = await packStorage.joinClass(' faiv-42 ');
    expect(result).toEqual({ ok: true, pack: { code: 'FAIV-42', name: 'Class 6A' } });
    expect(await packStorage.getActiveLibraryVocabIds()).toEqual(['47']);

    const snapshot = await live.getLiveContentSnapshot();
    expect(snapshot?.payload.customVocabularyLessons).toEqual([{ id: 'mine' }]);
    // The default Ellie's content is never loaded for a class. The one read of the live row is the short list of
    // lessons the owner keeps for the original Ellie (select=payload only), which no class may show.
    expect(calls.some((url) => url.includes('published_admin_content') && !url.includes('select=payload&') && !url.endsWith('select=payload'))).toBe(false);
  });

  it('exposes the teacher settings of the joined class, and none for default Ellie', async () => {
    const { packStorage } = loadModules();
    expect(await packStorage.getActivePackSettings()).toBeNull();
    await packStorage.joinClass('FAIV-42');
    expect(await packStorage.getActivePackSettings()).toEqual({
      name: 'Class 6A',
      welcome: 'Welcome 6A',
      hiddenGrammarTopics: ['Futur'],
      hiddenGrammarLessons: ['43'],
    });
    await packStorage.leaveClass();
    expect(await packStorage.getActivePackSettings()).toBeNull();
  });

  it('treats a pack without settings as nothing customised', async () => {
    delete (livePayload.payload as any).settings;
    const { packStorage } = loadModules();
    await packStorage.joinClass('FAIV-42');
    expect(await packStorage.getActivePackSettings()).toEqual({ name: 'Class 6A', welcome: '', hiddenGrammarTopics: [], hiddenGrammarLessons: [] });
  });

  it('restores the joined class after an app restart', async () => {
    await loadModules().packStorage.joinClass('FAIV-42');
    const restarted = loadModules().packStorage;
    expect(await restarted.getActivePack()).toEqual({ code: 'FAIV-42', name: 'Class 6A' });
    expect(await restarted.getActiveLibraryVocabIds()).toEqual(['47']);
  });

  it('goes back to the default content when leaving', async () => {
    const { packStorage, live } = loadModules();
    await packStorage.joinClass('FAIV-42');
    await packStorage.leaveClass();

    expect(await packStorage.getActivePack()).toBeNull();
    expect(await packStorage.getActiveLibraryVocabIds()).toBeNull();
    const snapshot = await live.getLiveContentSnapshot();
    expect(snapshot?.payload.customVocabularyLessons).toEqual([{ id: 'default' }]);
  });

  it('keeps default behaviour for an install that never joined a class', async () => {
    const { packStorage, live } = loadModules();
    expect(await packStorage.getActiveLibraryVocabIds()).toBeNull();
    const snapshot = await live.getLiveContentSnapshot();
    expect(snapshot?.payload.libraryVocabIds).toBeNull();
    expect(snapshot?.payload.customVocabularyLessons).toEqual([{ id: 'default' }]);
  });

  it('shows no library lessons, not all of them, if the class content has not loaded', async () => {
    const { packStorage } = loadModules();
    await packStorage.joinClass('FAIV-42');
    (globalThis as any).fetch = jest.fn(() => Promise.reject(new Error('offline')));
    const restarted = loadModules().packStorage;
    // Cached pack is used offline.
    expect(await restarted.getActiveLibraryVocabIds()).toEqual(['47']);
    for (const key of Object.keys(store)) if (key.includes(':PACK:')) delete store[key];
    const noCache = loadModules().packStorage;
    expect(await noCache.getActiveLibraryVocabIds()).toEqual([]);
  });
});

describe('teacher name stays current', () => {
  it('shows a renamed teacher after the next content refresh', async () => {
    const store: Record<string, string> = {};
    jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) => Promise.resolve(store[key] ?? null));
    jest.mocked(AsyncStorage.setItem).mockImplementation((key: string, value: string) => {
      store[key] = value;
      return Promise.resolve();
    });
    jest.mocked(AsyncStorage.removeItem).mockImplementation((key: string) => {
      delete store[key];
      return Promise.resolve();
    });
    let name = 'Mr Dupont';
    (globalThis as any).fetch = jest.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ code: 'FAIV-42', name, version: 1, publishedAt: 'x', payload: { libraryVocabIds: [] } }) })
    );
    let modules!: { packStorage: any; live: any };
    jest.isolateModules(() => {
      modules = {
        packStorage: require('../features/packs/packStorage'),
        live: require('../features/lessons/liveContentStorage'),
      };
    });
    await modules.packStorage.joinClass('FAIV-42');
    expect((await modules.packStorage.getActivePack()).name).toBe('Mr Dupont');

    name = 'Mrs Martin';
    // Screens refresh on every focus; Supabase is only asked again once the 10-minute window is over.
    const fetchesAfterJoin = jest.mocked((globalThis as any).fetch).mock.calls.length;
    await modules.live.getLiveContentSnapshot({ forceRefresh: true });
    expect(jest.mocked((globalThis as any).fetch).mock.calls.length).toBe(fetchesAfterJoin);
    expect((await modules.packStorage.getActivePack()).name).toBe('Mr Dupont');

    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60 * 1000);
    await modules.live.getLiveContentSnapshot({ forceRefresh: true });
    clock.mockRestore();
    expect((await modules.packStorage.getActivePack()).name).toBe('Mrs Martin');
  });
});

describe('teacher features switched off (the original Ellie)', () => {
  const loadWithoutFeatures = () => {
    let modules!: { packStorage: any; live: any };
    jest.isolateModules(() => {
      jest.doMock('../lib/config', () => ({
        teacherFeaturesEnabled: false,
        builtInTeacherCode: '',
        supabaseUrl: 'https://example.supabase.co',
        supabaseAnonKey: 'anon-key',
        studentAppUrl: 'https://example.github.io/ellie/',
      }));
      modules = {
        packStorage: require('../features/packs/packStorage'),
        live: require('../features/lessons/liveContentStorage'),
      };
    });
    jest.dontMock('../lib/config');
    return modules;
  };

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

  it('ignores a teacher code left over from a test, so every lesson shows', async () => {
    store['@ellie_active_pack_code_v1'] = 'SNYN-77';
    const { packStorage, live } = loadWithoutFeatures();
    expect(await live.getActivePackCode()).toBeNull();
    expect(await packStorage.getActivePack()).toBeNull();
    expect(await packStorage.getActiveLibraryVocabIds()).toBeNull();
    expect(await packStorage.getActivePackSettings()).toBeNull();
  });

  it('does not react to a ?teacher= link', async () => {
    (globalThis as any).window = { location: { search: '?teacher=SNYN-77' } };
    const fetchSpy = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(null) }));
    (globalThis as any).fetch = fetchSpy;
    try {
      const { packStorage } = loadWithoutFeatures();
      await packStorage.applyEntryTeacherCode();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(store['@ellie_active_pack_code_v1']).toBeUndefined();
    } finally {
      delete (globalThis as any).window;
    }
  });

  it('counts nothing', async () => {
    store['@ellie_active_pack_code_v1'] = 'SNYN-77';
    const fetchSpy = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(null) }));
    (globalThis as any).fetch = fetchSpy;
    const { packStorage } = loadWithoutFeatures();
    await packStorage.recordPackOpenOncePerDay(new Date('2026-10-06T10:00:00Z'));
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('a teacher link on a site with teacher features off', () => {
  const load = (enabled: boolean) => {
    let storage!: any;
    jest.isolateModules(() => {
      jest.doMock('../lib/config', () => ({
        teacherFeaturesEnabled: enabled,
        builtInTeacherCode: '',
        supabaseUrl: 'https://example.supabase.co',
        supabaseAnonKey: 'anon-key',
        studentAppUrl: 'https://example.github.io/ellie/',
      }));
      storage = require('../features/packs/packStorage');
    });
    jest.dontMock('../lib/config');
    return storage;
  };
  const setSearch = (search: string | null) => {
    if (search === null) delete (globalThis as any).window;
    else (globalThis as any).window = { location: { search } };
  };
  afterEach(() => setSearch(null));

  it('is blocked, whatever the code looks like', () => {
    const storage = load(false);
    ['?teacher=SNYN-77', '?teacher=', '?teacher', '?x=1&teacher=abc'].forEach((search) => {
      setSearch(search);
      expect(storage.isTeacherLinkBlocked()).toBe(true);
    });
  });

  it('lets a normal address through', () => {
    const storage = load(false);
    ['', '?x=1', '?teachers=1'].forEach((search) => {
      setSearch(search);
      expect(storage.isTeacherLinkBlocked()).toBe(false);
    });
    setSearch(null);
    expect(storage.isTeacherLinkBlocked()).toBe(false);
  });

  it('is never blocked on the test site, where teacher features are on', () => {
    setSearch('?teacher=SNYN-77');
    expect(load(true).isTeacherLinkBlocked()).toBe(false);
  });
});
