import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../lib/config', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

const mockUpsert = jest.fn((_rows: any[]) => Promise.resolve({ error: null }));
const mockXpUpdate = jest.fn((_values: any) => ({ eq: () => Promise.resolve({ error: null }) }));
const mockDeleteMatch = jest.fn();
let mockSignedInAs: string | null = 'student-1';

jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      getSession: () =>
        Promise.resolve({
          data: { session: mockSignedInAs ? { access_token: 'token', user: { id: mockSignedInAs } } : null },
          error: null,
        }),
    },
    from: () => ({
      upsert: (rows: any[]) => mockUpsert(rows),
      update: (values: any) => mockXpUpdate(values),
      delete: () => {
        const chain: any = { eq: (...args: unknown[]) => (mockDeleteMatch(...args), chain), then: (done: any) => done({ error: null }) };
        return chain;
      },
    }),
  }),
}));

import {
  deleteProgressItemFromCloudIfSignedIn,
  dropQueuedCloudUploads,
  flushQueuedCloudUploads,
  queueCloudUploadJobIfSignedIn,
  syncProgressItemToCloudIfSignedIn,
  syncXPToCloudIfSignedIn,
} from '../features/account/accountStorage';

const answer = (key: string) => ({ type: 'grammar_correct' as const, itemKey: key, value: {} });

beforeEach(() => {
  jest.useFakeTimers();
  mockUpsert.mockClear();
  mockXpUpdate.mockClear();
  mockSignedInAs = 'student-1';
  const store: Record<string, string> = { '@ellie_account_progress_owner': 'student-1' };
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

afterEach(() => {
  dropQueuedCloudUploads();
  jest.useRealTimers();
});

describe('grouped uploads', () => {
  it('sends a whole quiz in one request, not one per answer', async () => {
    for (const key of ['q1', 'q2', 'q3', 'q4', 'q5']) await syncProgressItemToCloudIfSignedIn(answer(key));
    expect(mockUpsert).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(29_000);
    expect(mockUpsert).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1_000);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    expect(mockUpsert.mock.calls[0][0].map((row: any) => row.item_key)).toEqual(['q1', 'q2', 'q3', 'q4', 'q5']);
  });

  it('keeps only the latest XP total and one copy of each job', async () => {
    const job = jest.fn(() => Promise.resolve());
    for (const xp of [10, 20, 30]) {
      await syncXPToCloudIfSignedIn(xp);
      await queueCloudUploadJobIfSignedIn('daily-xp', job);
    }

    await flushQueuedCloudUploads();
    expect(mockXpUpdate).toHaveBeenCalledTimes(1);
    expect(mockXpUpdate.mock.calls[0][0].xp).toBe(30);
    expect(job).toHaveBeenCalledTimes(1);
  });

  it('does not wait for ever while answers keep coming', async () => {
    for (let second = 0; second < 95; second += 5) {
      await syncProgressItemToCloudIfSignedIn(answer(`q${second}`));
      await jest.advanceTimersByTimeAsync(5_000);
    }
    expect(mockUpsert.mock.calls.length).toBeGreaterThanOrEqual(1);
  });

  it('marks each item pending until its upload succeeded', async () => {
    await syncProgressItemToCloudIfSignedIn(answer('q1'));
    await Promise.resolve();
    const { getPendingCloudUploads } = require('../features/account/pendingCloudUploads');
    expect([...(await getPendingCloudUploads())]).toEqual(['grammar_correct:q1']);

    await flushQueuedCloudUploads();
    expect((await getPendingCloudUploads()).size).toBe(0);
  });

  it('keeps the item pending when the upload fails', async () => {
    mockUpsert.mockImplementationOnce(() => Promise.resolve({ error: { message: 'offline' } }) as any);
    await syncProgressItemToCloudIfSignedIn(answer('q1'));
    await flushQueuedCloudUploads();
    const { getPendingCloudUploads } = require('../features/account/pendingCloudUploads');
    expect([...(await getPendingCloudUploads())]).toEqual(['grammar_correct:q1']);
  });

  it('never sends a batch to another account', async () => {
    await syncProgressItemToCloudIfSignedIn(answer('q1'));
    await syncXPToCloudIfSignedIn(50);
    mockSignedInAs = 'student-2';

    await flushQueuedCloudUploads();
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(mockXpUpdate).not.toHaveBeenCalled();
  });

  it('sends nothing after the progress was erased', async () => {
    await syncProgressItemToCloudIfSignedIn(answer('q1'));
    dropQueuedCloudUploads();

    await jest.advanceTimersByTimeAsync(60_000);
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('does not bring back an item deleted while it was waiting', async () => {
    await syncProgressItemToCloudIfSignedIn(answer('q1'));
    await syncProgressItemToCloudIfSignedIn(answer('q2'));
    await deleteProgressItemFromCloudIfSignedIn('grammar_correct', 'q1');

    await flushQueuedCloudUploads();
    expect(mockUpsert.mock.calls[0][0].map((row: any) => row.item_key)).toEqual(['q2']);
  });

  it('queues nothing when nobody is signed in', async () => {
    mockSignedInAs = null;
    expect(await syncProgressItemToCloudIfSignedIn(answer('q1'))).toBeNull();
    await flushQueuedCloudUploads();
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});
