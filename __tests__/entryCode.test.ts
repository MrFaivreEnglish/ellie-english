import AsyncStorage from '@react-native-async-storage/async-storage';
import { makeTeacherLink } from '../features/packs/teacherPackLogic';

const store: Record<string, string> = {};
const calls: string[] = [];

const pack = {
  code: 'FAIV-42',
  name: 'Mr Dupont',
  version: 2,
  publishedAt: 'x',
  payload: { customVocabularyLessons: [], libraryVocabIds: ['47'], settings: { welcome: 'Hi', hiddenGrammarTopics: [] } },
};

// Loads the pack modules with a given baked-in teacher code, as if built with it.
const loadWith = (builtInTeacherCode: string) => {
  let packStorage!: typeof import('../features/packs/packStorage');
  jest.isolateModules(() => {
    jest.doMock('../lib/config', () => ({
      supabaseUrl: 'https://example.supabase.co',
      supabaseAnonKey: 'anon-key',
      builtInTeacherCode,
      teacherFeaturesEnabled: true,
      studentAppUrl: 'https://example.github.io/ellie/',
    }));
    packStorage = require('../features/packs/packStorage');
  });
  return packStorage;
};

const setUrl = (search: string | null) => {
  if (search === null) delete (globalThis as any).window;
  else (globalThis as any).window = { location: { search } };
};

beforeEach(() => {
  for (const key of Object.keys(store)) delete store[key];
  calls.length = 0;
  setUrl(null);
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
      return Promise.resolve({ ok: true, json: () => Promise.resolve(wanted === 'FAIV-42' ? pack : null) });
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve([{ version: 1, published_at: 'x', payload: {} }]) });
  });
});

afterEach(() => {
  setUrl(null);
});

describe('teacher link', () => {
  it('builds the link from the app address and the code', () => {
    expect(makeTeacherLink('https://example.github.io/ellie/', 'FAIV-42')).toBe('https://example.github.io/ellie/?teacher=FAIV-42');
    expect(makeTeacherLink('https://example.github.io/ellie', 'FAIV-42')).toBe('https://example.github.io/ellie/?teacher=FAIV-42');
    expect(makeTeacherLink('https://example.github.io/ellie/?x=1#top', 'FAIV-42')).toBe('https://example.github.io/ellie/?teacher=FAIV-42');
  });

  it('is read from the web address, upper-cased', () => {
    setUrl('?teacher=faiv-42');
    expect(loadWith('').readTeacherCodeFromUrl()).toBe('FAIV-42');
  });

  it('ignores a missing or malformed code, and non-web platforms', () => {
    const storage = loadWith('');
    setUrl('?other=1');
    expect(storage.readTeacherCodeFromUrl()).toBeNull();
    setUrl('?teacher=a b');
    expect(storage.readTeacherCodeFromUrl()).toBeNull();
    setUrl('?teacher=abc');
    expect(storage.readTeacherCodeFromUrl()).toBeNull();
    setUrl(null);
    expect(storage.readTeacherCodeFromUrl()).toBeNull();
  });
});

describe('opening Ellie from a teacher link', () => {
  it('joins that teacher and remembers it for the next visit', async () => {
    setUrl('?teacher=faiv-42');
    await loadWith('').applyEntryTeacherCode();

    // Next visit: no link in the address, still that teacher.
    setUrl(null);
    const next = loadWith('');
    expect(await next.getActivePack()).toEqual({ code: 'FAIV-42', name: 'Mr Dupont' });
    expect(await next.getActiveLibraryVocabIds()).toEqual(['47']);
  });

  it('keeps the default Ellie for an unknown code', async () => {
    setUrl('?teacher=NOPE-00');
    const storage = loadWith('');
    await storage.applyEntryTeacherCode();
    expect(await storage.getActivePack()).toBeNull();
    expect(await storage.getActiveLibraryVocabIds()).toBeNull();
  });

  it('keeps the default Ellie when the server cannot be reached', async () => {
    (globalThis as any).fetch = jest.fn(() => Promise.reject(new Error('offline')));
    setUrl('?teacher=FAIV-42');
    const storage = loadWith('');
    await storage.applyEntryTeacherCode();
    expect(await storage.getActivePack()).toBeNull();
  });

  it('does nothing without a link, so the default Ellie is untouched', async () => {
    const storage = loadWith('');
    await storage.applyEntryTeacherCode();
    expect(calls).toEqual([]);
    expect(await storage.getActivePack()).toBeNull();
  });
});

describe("a teacher's own build of Ellie (built-in code)", () => {
  it('is locked to that teacher', () => {
    expect(loadWith('FAIV-42').isTeacherCodeLocked()).toBe(true);
    expect(loadWith('').isTeacherCodeLocked()).toBe(false);
  });

  it('adopts the code at launch even with no network, showing nothing from the default Ellie', async () => {
    (globalThis as any).fetch = jest.fn(() => Promise.reject(new Error('offline')));
    const storage = loadWith('FAIV-42');
    await storage.applyEntryTeacherCode();
    expect((await storage.getActivePack())?.code).toBe('FAIV-42');
    expect(await storage.getActiveLibraryVocabIds()).toEqual([]);
  });

  it('switches away from a code the student had typed before', async () => {
    store['@ellie_active_pack_code_v1'] = 'OLD-111';
    store['@ellie_active_pack_name_v1'] = 'Someone else';
    const storage = loadWith('FAIV-42');
    await storage.applyEntryTeacherCode();
    expect((await storage.getActivePack())?.code).toBe('FAIV-42');
  });

  it('ignores a teacher link, because the build already decides', async () => {
    setUrl('?teacher=OTHER-9');
    const storage = loadWith('FAIV-42');
    await storage.applyEntryTeacherCode();
    expect((await storage.getActivePack())?.code).toBe('FAIV-42');
  });
});
