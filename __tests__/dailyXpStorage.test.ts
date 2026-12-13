import AsyncStorage from '@react-native-async-storage/async-storage';

const mockUpsertDailyXp = jest.fn((_days: Array<{ day: string; xp: number }>) => Promise.resolve(1));

jest.mock('../features/account/accountStorage', () => ({
  syncXPToCloudIfSignedIn: jest.fn(() => Promise.resolve()),
  queueCloudUploadJobIfSignedIn: jest.fn((_key: string, job: () => Promise<unknown>) => job()),
  upsertDailyXpIfSignedIn: (days: Array<{ day: string; xp: number }>) => mockUpsertDailyXp(days),
  getSignedInAccountIdIfSignedIn: jest.fn(() => Promise.resolve('me-id')),
  forgetLeaderboardCache: jest.fn(),
}));

import {
  clearDailyXpLog,
  getDailyXpLog,
  getRecentDailyXp,
  getWeekXp,
  recordDailyXp,
  syncDailyXpToCloud,
} from '../features/progress/dailyXpStorage';
import { addXP, awardActivityXPOnceToday, clearLocalXPProgress, grantXP } from '../features/progress/xpStorage';

const store: Record<string, string> = {};

// Wednesday 28 October 2026, so the week is Monday 26th to Sunday 1st.
const WEDNESDAY = new Date(2026, 9, 28, 12, 0, 0);

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  mockUpsertDailyXp.mockClear();

  jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) => Promise.resolve(store[key] ?? null));
  jest.mocked(AsyncStorage.setItem).mockImplementation((key: string, value: string) => {
    store[key] = value;
    return Promise.resolve();
  });
  jest.mocked(AsyncStorage.removeItem).mockImplementation((key: string) => {
    delete store[key];
    return Promise.resolve();
  });
  jest.mocked(AsyncStorage.getAllKeys).mockImplementation(() => Promise.resolve(Object.keys(store)));
  jest.mocked(AsyncStorage.multiRemove).mockImplementation((keys: readonly string[]) => {
    (keys as string[]).forEach((k) => delete store[k]);
    return Promise.resolve();
  });
});

describe('the daily XP log', () => {
  it('adds up what was earned on a day, split by where it came from', async () => {
    await recordDailyXp(40, 'grammar', WEDNESDAY);
    await recordDailyXp(25, 'vocabulary', WEDNESDAY);
    await recordDailyXp(20, 'bonus', WEDNESDAY);

    const log = await getDailyXpLog();
    expect(log['2026-10-28']).toEqual({ total: 85, grammar: 40, vocabulary: 25, bonus: 20, other: 0 });
  });

  it('ignores zero, negative and non-numeric amounts', async () => {
    await recordDailyXp(0, 'grammar', WEDNESDAY);
    await recordDailyXp(-5, 'grammar', WEDNESDAY);
    await recordDailyXp(Number.NaN, 'grammar', WEDNESDAY);
    expect(await getDailyXpLog()).toEqual({});
  });

  it('keeps every amount when several are recorded at once', async () => {
    await Promise.all([1, 2, 3, 4, 5].map((n) => recordDailyXp(n, 'vocabulary', WEDNESDAY)));
    expect((await getDailyXpLog())['2026-10-28'].total).toBe(15);
  });

  it('keeps only the most recent days', async () => {
    for (let day = 1; day <= 20; day += 1) {
      await recordDailyXp(10, 'grammar', new Date(2026, 9, day));
    }
    const days = Object.keys(await getDailyXpLog());
    expect(days).toHaveLength(14);
    expect(days[0]).toBe('2026-10-07');
  });

  it('survives corrupt stored data', async () => {
    store['@ellie_daily_xp_v1'] = '{not json';
    expect(await getDailyXpLog()).toEqual({});
    store['@ellie_daily_xp_v1'] = JSON.stringify({ '2026-10-28': { total: 'lots' }, '2026-10-27': { total: 30, grammar: 30 } });
    expect(Object.keys(await getDailyXpLog())).toEqual(['2026-10-27']);
  });
});

describe('the week total', () => {
  it('counts Monday to Sunday of the current week only', async () => {
    await recordDailyXp(100, 'grammar', new Date(2026, 9, 25)); // Sunday before
    await recordDailyXp(50, 'grammar', new Date(2026, 9, 26)); // Monday
    await recordDailyXp(30, 'vocabulary', WEDNESDAY);

    const week = await getWeekXp(WEDNESDAY);
    expect(week.weekStart).toBe('2026-10-26');
    expect(week.xp).toBe(80);
    expect(week.sources).toEqual({ grammar: 50, vocabulary: 30, bonus: 0, other: 0 });
  });

  it('counts a big day in full', async () => {
    await recordDailyXp(1900, 'grammar', WEDNESDAY);
    expect((await getWeekXp(WEDNESDAY)).xp).toBe(1900);
  });
});

describe('copying to the cloud', () => {
  it('sends this week and all of last week, in full, and nothing older', async () => {
    await recordDailyXp(10, 'grammar', new Date(2026, 9, 18)); // the Sunday before last week
    await recordDailyXp(15, 'grammar', new Date(2026, 9, 19)); // last week's Monday
    await recordDailyXp(20, 'grammar', new Date(2026, 9, 22));
    await recordDailyXp(2300, 'vocabulary', WEDNESDAY);

    expect(await getRecentDailyXp(WEDNESDAY)).toEqual([
      { day: '2026-10-19', xp: 15 },
      { day: '2026-10-22', xp: 20 },
      { day: '2026-10-28', xp: 2300 },
    ]);
  });

  it('still sends last week\'s Monday when the student first opens Ellie on a Sunday', async () => {
    const sunday = new Date(2026, 10, 1, 20, 0, 0);
    await recordDailyXp(40, 'grammar', new Date(2026, 9, 19));
    expect(await getRecentDailyXp(sunday)).toEqual([{ day: '2026-10-19', xp: 40 }]);
  });

  it('does not call the server when there is nothing to send', async () => {
    await syncDailyXpToCloud();
    expect(mockUpsertDailyXp).not.toHaveBeenCalled();
  });

  it('does not send the same days twice, but sends them again once they change', async () => {
    await recordDailyXp(10, 'grammar');
    await syncDailyXpToCloud();
    await syncDailyXpToCloud();
    expect(mockUpsertDailyXp).toHaveBeenCalledTimes(1);

    await recordDailyXp(5, 'grammar');
    await syncDailyXpToCloud();
    expect(mockUpsertDailyXp).toHaveBeenCalledTimes(2);
  });

  it('tries again next time when an upload failed', async () => {
    await recordDailyXp(10, 'grammar');
    mockUpsertDailyXp.mockRejectedValueOnce(new Error('offline'));
    await syncDailyXpToCloud();
    await syncDailyXpToCloud();
    expect(mockUpsertDailyXp).toHaveBeenCalledTimes(2);
  });

  it('never throws when the upload fails', async () => {
    await recordDailyXp(10, 'grammar');
    mockUpsertDailyXp.mockRejectedValueOnce(new Error('offline'));
    await expect(syncDailyXpToCloud()).resolves.toBeUndefined();
  });
});

describe('earning XP feeds the log', () => {
  beforeEach(async () => {
    await clearLocalXPProgress();
  });

  it('records addXP with its source and copies it to the cloud', async () => {
    await addXP(20, 'bonus');
    const today = Object.values(await getDailyXpLog())[0];
    expect(today).toMatchObject({ total: 20, bonus: 20 });
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    expect(mockUpsertDailyXp).toHaveBeenCalled();
  });

  it('records what grantXP actually banked, under the source it was given', async () => {
    const granted = await grantXP(30, 'grammar');
    expect(granted).toBe(30);
    expect(Object.values(await getDailyXpLog())[0]).toMatchObject({ total: 30, grammar: 30 });
  });

  it('passes the source through awardActivityXPOnceToday, replays included', async () => {
    await awardActivityXPOnceToday('lesson-1', 40, 'vocabulary');
    await awardActivityXPOnceToday('lesson-1', 40, 'vocabulary');
    expect(Object.values(await getDailyXpLog())[0]).toMatchObject({ total: 50, vocabulary: 50 });
  });

  it('files XP under "other" when no source is given', async () => {
    await addXP(15);
    expect(Object.values(await getDailyXpLog())[0]).toMatchObject({ total: 15, other: 15 });
  });

  it('does not log a gain of nothing', async () => {
    await addXP(0, 'grammar');
    expect(await getDailyXpLog()).toEqual({});
  });

  it('is wiped with the rest of the local XP progress', async () => {
    await addXP(20, 'grammar');
    await clearLocalXPProgress();
    expect(await getDailyXpLog()).toEqual({});
  });

  it('can be cleared on its own', async () => {
    await recordDailyXp(10, 'grammar');
    await clearDailyXpLog();
    expect(await getDailyXpLog()).toEqual({});
  });
});
