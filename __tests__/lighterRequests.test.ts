import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../lib/config', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

// What the app asks Supabase for: one request where it used two, nothing when a recent answer will do.
const mockRpc = jest.fn();
const mockFrom = jest.fn();
const mockGt = jest.fn();

jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      getSession: () =>
        Promise.resolve({ data: { session: { access_token: 'token', user: { id: 'student-1' } } }, error: null }),
    },
    rpc: (name: string, args: unknown) => mockRpc(name, args),
    from: (table: string) => mockFrom(table),
  }),
}));

import {
  fetchAccountXpStateIfSignedIn,
  fetchCloudProgressItems,
  fetchLeaderboard,
  forgetLeaderboardCache,
} from '../features/account/accountStorage';

// A query builder answering with rows, recording .gt() filters.
const query = (rows: unknown, single = false) => {
  const chain: any = {
    select: () => chain,
    eq: () => chain,
    gt: (...args: unknown[]) => {
      mockGt(...args);
      return chain;
    },
    maybeSingle: () => Promise.resolve({ data: rows, error: null }),
    then: (done: any) => done({ data: single ? rows : rows, error: null }),
  };
  return chain;
};

beforeEach(() => {
  mockRpc.mockReset();
  mockFrom.mockReset();
  mockGt.mockReset();
  forgetLeaderboardCache();
  const store: Record<string, string> = { '@ellie_account_progress_owner': 'student-1' };
  jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) => Promise.resolve(store[key] ?? null));
});

describe('XP read before XP is given', () => {
  it('takes one request', async () => {
    mockRpc.mockResolvedValue({
      data: {
        xp: 1200,
        xpResetAt: null,
        xpResetSeen: null,
        dayItem: { type: 'achievement', item_key: 'xp_day', value: { total: 40 }, updated_at: '2026-12-13T10:00:00Z' },
      },
      error: null,
    });
    const state = await fetchAccountXpStateIfSignedIn('xp_day');
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('get_my_xp_state', { p_day_key: 'xp_day' });
    expect(mockFrom).not.toHaveBeenCalled();
    expect(state).toEqual({
      xp: 1200,
      xpDayItem: { type: 'achievement', itemKey: 'xp_day', value: { total: 40 }, updatedAt: '2026-12-13T10:00:00Z' },
      pendingXpResetAt: undefined,
    });
  });

  it('reports an owner reset the account has not taken', async () => {
    mockRpc.mockResolvedValue({ data: { xp: 0, xpResetAt: '2026-12-12T08:00:00Z', xpResetSeen: null, dayItem: null }, error: null });
    expect((await fetchAccountXpStateIfSignedIn('xp_day'))?.pendingXpResetAt).toBe('2026-12-12T08:00:00Z');
  });

  it('falls back to the two reads on a server without the function, and stops asking for it', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    mockFrom.mockImplementation((table: string) =>
      table === 'student_profiles' ? query({ id: 'student-1', xp: 300 }, true) : query(null, true)
    );
    expect((await fetchAccountXpStateIfSignedIn('xp_day'))?.xp).toBe(300);
    expect((await fetchAccountXpStateIfSignedIn('xp_day'))?.xp).toBe(300);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledTimes(4);
  });
});

describe('leaderboard', () => {
  it('reuses a board asked for in the last 90 seconds, per scope', async () => {
    mockRpc.mockResolvedValue({ data: { rows: [] }, error: null });
    const now = Date.now();
    await fetchLeaderboard('week', now);
    await fetchLeaderboard('week', now + 60_000);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    await fetchLeaderboard('year', now + 60_000);
    expect(mockRpc).toHaveBeenCalledTimes(2);
    await fetchLeaderboard('week', now + 100_000);
    expect(mockRpc).toHaveBeenCalledTimes(3);
  });

  it('asks again once this phone has sent XP', async () => {
    mockRpc.mockResolvedValue({ data: { rows: [] }, error: null });
    const now = Date.now();
    await fetchLeaderboard('week', now);
    forgetLeaderboardCache();
    await fetchLeaderboard('week', now + 1000);
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });
});

describe('progress pulled at launch', () => {
  it('asks only for items uploaded after a time when given one', async () => {
    mockFrom.mockImplementation(() => query([]));
    await fetchCloudProgressItems({ since: '2026-12-13T09:00:00.000Z' });
    expect(mockGt).toHaveBeenCalledWith('updated_at', '2026-12-13T09:00:00.000Z');
    mockGt.mockReset();
    await fetchCloudProgressItems();
    expect(mockGt).not.toHaveBeenCalled();
  });
});
