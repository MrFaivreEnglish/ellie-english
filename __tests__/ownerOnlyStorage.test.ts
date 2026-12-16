jest.mock('../lib/config', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

import AsyncStorage from '@react-native-async-storage/async-storage';

const load = () => {
  let storage: typeof import('../features/packs/ownerOnlyStorage');
  jest.isolateModules(() => {
    storage = require('../features/packs/ownerOnlyStorage');
  });
  return storage!;
};

const liveRow = (lessonEdits: unknown) => ({ ok: true, status: 200, json: () => Promise.resolve([{ lessonEdits }]) });

afterEach(() => {
  jest.restoreAllMocks();
  jest.mocked(AsyncStorage.getItem).mockImplementation(() => Promise.resolve(null));
});

describe('the lessons kept for the original Ellie', () => {
  it('are the ones whose edit says so, in vocabulary and in grammar', () => {
    const { ownerOnlyFromEdits } = load();
    expect(
      ownerOnlyFromEdits({
        vocabulary: { '1': { ownerOnly: true }, '2': { hidden: true }, '3': { ownerOnly: true, hidden: true } },
        grammar: { '9': { ownerOnly: true } },
      })
    ).toEqual({ vocabulary: ['1', '3'], grammar: ['9'] });
    expect(ownerOnlyFromEdits(undefined)).toEqual({ vocabulary: [], grammar: [] });
    expect(ownerOnlyFromEdits({ vocabulary: { '1': { ownerOnly: false } } })).toEqual({ vocabulary: [], grammar: [] });
  });

  it('are read from the published live content, and remembered for next time', async () => {
    const { getOwnerOnlyLessons } = load();
    global.fetch = jest.fn(() => Promise.resolve(liveRow({ vocabulary: { '7': { ownerOnly: true } }, grammar: {} }))) as any;
    expect(await getOwnerOnlyLessons({ forceRefresh: true })).toEqual({ vocabulary: ['7'], grammar: [] });
    expect(jest.mocked(global.fetch).mock.calls[0][0]).toBe('https://example.supabase.co/rest/v1/published_admin_content?id=eq.live&select=lessonEdits:payload->lessonEdits');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('@ellie_owner_only_v1', JSON.stringify({ vocabulary: ['7'], grammar: [] }));
  });

  it('keep the last answer when the live content cannot be reached, so a class offline keeps the same rule', async () => {
    const { getOwnerOnlyLessons } = load();
    global.fetch = jest.fn(() => Promise.reject(new Error('offline'))) as any;
    jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) => Promise.resolve(key === '@ellie_owner_only_v1' ? JSON.stringify({ vocabulary: ['7'], grammar: ['3'] }) : null));
    expect(await getOwnerOnlyLessons({ forceRefresh: true })).toEqual({ vocabulary: ['7'], grammar: ['3'] });
  });

  it('are none when nothing was ever read, so nothing is hidden by mistake', async () => {
    const { getOwnerOnlyLessons } = load();
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve([]) })) as any;
    expect(await getOwnerOnlyLessons({ forceRefresh: true })).toEqual({ vocabulary: [], grammar: [] });
  });
});
