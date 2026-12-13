import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../lib/config', () => ({
  teacherFeaturesEnabled: true,
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

// Content refreshes send the version the phone has, so an unchanged answer carries no lessons.
const store: Record<string, string> = {};
const later = (minutes: number) => jest.spyOn(Date, 'now').mockReturnValue(Date.now() + minutes * 60 * 1000);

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

const okJson = (value: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(value) });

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

afterEach(() => jest.restoreAllMocks());

describe('default content', () => {
  it('asks only for another version once it has one, and keeps its copy when none comes back', async () => {
    const urls: string[] = [];
    (globalThis as any).fetch = jest.fn((url: string) => {
      urls.push(url);
      if (url.includes('version=neq.3')) return okJson([]);
      return okJson([{ version: 3, published_at: 'x', payload: { customVocabularyLessons: [{ id: 'teacher-lesson' }] } }]);
    });
    const { live } = loadModules();

    const first = await live.getLiveContentSnapshot();
    expect(urls[0]).not.toContain('version=neq');
    expect(first?.version).toBe(3);

    later(11);
    const second = await live.getLiveContentSnapshot({ forceRefresh: true });
    expect(urls[1]).toContain('version=neq.3');
    expect(second?.version).toBe(3);
    expect(second?.payload.customVocabularyLessons).toEqual([{ id: 'teacher-lesson' }]);
  });

  it('takes a new version when one is published', async () => {
    let version = 3;
    (globalThis as any).fetch = jest.fn(() =>
      okJson([{ version, published_at: 'x', payload: { customVocabularyLessons: [{ id: `v${version}` }] } }])
    );
    const { live } = loadModules();
    await live.getLiveContentSnapshot();
    version = 4;
    later(11);
    const next = await live.getLiveContentSnapshot({ forceRefresh: true });
    expect(next?.version).toBe(4);
    expect(next?.payload.customVocabularyLessons).toEqual([{ id: 'v4' }]);
  });
});

describe('class packs', () => {
  const pack = (version: number, name = 'Class 6A') => ({
    code: 'FAIV-42',
    name,
    version,
    publishedAt: 'x',
    payload: { libraryVocabIds: ['47'], customVocabularyLessons: [{ id: `lesson-v${version}` }] },
  });

  it('sends the version it has and keeps its lessons when the server says nothing changed', async () => {
    const bodies: any[] = [];
    (globalThis as any).fetch = jest.fn((_url: string, init?: any) => {
      const body = JSON.parse(init.body);
      bodies.push(body);
      if (body.p_known_version === 2) return okJson({ code: 'FAIV-42', name: 'Mrs Martin', version: 2, unchanged: true });
      return okJson(pack(2));
    });
    const { packStorage, live } = loadModules();
    await packStorage.joinClass('FAIV-42');

    later(11);
    const snapshot = await live.getLiveContentSnapshot({ forceRefresh: true });
    expect(bodies[bodies.length - 1]).toEqual({ p_code: 'FAIV-42', p_known_version: 2 });
    expect(snapshot?.payload.customVocabularyLessons).toEqual([{ id: 'lesson-v2' }]);
    expect((await packStorage.getActivePack())?.name).toBe('Mrs Martin');
  });

  it('asks the old way when the server does not know the version yet', async () => {
    const bodies: any[] = [];
    (globalThis as any).fetch = jest.fn((_url: string, init?: any) => {
      const body = JSON.parse(init.body);
      bodies.push(body);
      if ('p_known_version' in body) return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
      return okJson(pack(5));
    });
    const { packStorage, live } = loadModules();
    await packStorage.joinClass('FAIV-42');

    later(11);
    const snapshot = await live.getLiveContentSnapshot({ forceRefresh: true });
    expect(bodies.slice(-2)).toEqual([{ p_code: 'FAIV-42', p_known_version: 5 }, { p_code: 'FAIV-42' }]);
    expect(snapshot?.version).toBe(5);
  });
});
