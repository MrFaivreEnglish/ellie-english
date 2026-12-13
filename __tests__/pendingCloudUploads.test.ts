import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  clearAllPendingCloudUploads,
  clearPendingCloudUploads,
  cloudItemId,
  getPendingCloudUploads,
  markCloudUploadPending,
  isFullUploadRecent,
  markFullCloudUploadDone,
  pickPendingItems,
  wasFullCloudUploadThisWeek,
} from '../features/account/pendingCloudUploads';

const store: Record<string, string> = {};

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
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

describe('what still has to reach the account online', () => {
  it('remembers failed uploads and forgets them once sent', async () => {
    await markCloudUploadPending('vocab_learnt', 'lesson:cat|chat');
    await markCloudUploadPending('grammar_correct', 'lesson:q1');
    await markCloudUploadPending('vocab_learnt', 'lesson:cat|chat'); // twice is still once
    expect([...(await getPendingCloudUploads())]).toEqual(['vocab_learnt:lesson:cat|chat', 'grammar_correct:lesson:q1']);

    await clearPendingCloudUploads(['vocab_learnt:lesson:cat|chat']);
    expect([...(await getPendingCloudUploads())]).toEqual(['grammar_correct:lesson:q1']);

    await clearAllPendingCloudUploads();
    expect((await getPendingCloudUploads()).size).toBe(0);
  });

  it('keeps every mark when many arrive at once', async () => {
    await Promise.all(Array.from({ length: 30 }, (_, i) => markCloudUploadPending('grammar_correct', `q${i}`)));
    expect((await getPendingCloudUploads()).size).toBe(30);
  });

  it('picks the local items that are pending, by type and key', () => {
    const items = [
      { type: 'vocab_learnt' as const, itemKey: 'a' },
      { type: 'grammar_correct' as const, itemKey: 'a' },
      { type: 'timer_best' as const, itemKey: 'b' },
    ];
    const pending = new Set([cloudItemId('grammar_correct', 'a')]);
    expect(pickPendingItems(items, pending)).toEqual([{ type: 'grammar_correct', itemKey: 'a' }]);
  });

  it('does one full copy a week', async () => {
    expect(await wasFullCloudUploadThisWeek()).toBe(false);
    await markFullCloudUploadDone();
    expect(await wasFullCloudUploadThisWeek()).toBe(true);
  });

  it('counts a full copy as recent for 7 days', () => {
    expect(isFullUploadRecent('2026-12-13', '2026-12-13')).toBe(true);
    expect(isFullUploadRecent('2026-12-07', '2026-12-13')).toBe(true);
    expect(isFullUploadRecent('2026-12-06', '2026-12-13')).toBe(false);
    expect(isFullUploadRecent('2026-11-28', '2026-12-03')).toBe(true);
    expect(isFullUploadRecent('2026-12-20', '2026-12-13')).toBe(false);
    expect(isFullUploadRecent(null, '2026-12-13')).toBe(false);
    expect(isFullUploadRecent('nonsense', '2026-12-13')).toBe(false);
  });
});
