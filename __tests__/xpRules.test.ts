import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';

jest.mock('../features/account/accountStorage', () => ({
  syncXPToCloudIfSignedIn: jest.fn(() => Promise.resolve()),
  syncProgressItemToCloudIfSignedIn: jest.fn(() => Promise.resolve()),
  fetchAccountXpStateIfSignedIn: jest.fn(() => Promise.resolve(null)),
  upsertDailyXpIfSignedIn: jest.fn(() => Promise.resolve()),
}));
jest.mock('../features/vocabulary/reviewWordsStorage', () => ({
  recordReviewMistake: jest.fn(() => Promise.resolve()),
  recordReviewSuccess: jest.fn(() => Promise.resolve()),
}));
jest.mock('../features/progress/streakStorage', () => ({ recordPracticeToday: jest.fn(() => Promise.resolve()) }));

import {
  awardActivityXPBatch,
  clearLocalXPProgress,
  getXP,
  hasActivityXpAwardedToday,
  markPracticeActivityToday,
  markWordXpAwardedToday,
  previewActivityXPBatch,
} from '../features/progress/xpStorage';
import { XP_REWARDS, REPLAY_XP_FRACTION, DAILY_XP_BANDS, FULL_XP_SPACING_DAYS, getReplayXpFraction } from '../features/progress/xpRewards';
import { pruneOldDailyXPRecords } from '../features/progress/xpStorage';
import { useTypingGame } from '../features/vocabulary/useTypingGame';

const store: Record<string, string> = {};

beforeEach(async () => {
  for (const k of Object.keys(store)) delete store[k];
  jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) => Promise.resolve(store[key] ?? null));
  jest.mocked(AsyncStorage.setItem).mockImplementation((key: string, value: string) => {
    store[key] = value;
    return Promise.resolve();
  });
  jest.mocked(AsyncStorage.getAllKeys).mockImplementation(() => Promise.resolve(Object.keys(store)));
  jest.mocked(AsyncStorage.multiRemove).mockImplementation((keys: readonly string[]) => {
    (keys as string[]).forEach((k) => delete store[k]);
    return Promise.resolve();
  });
  await clearLocalXPProgress();
});

const grammarItem = (n: number) => ({ activityKey: `grammar:lesson:quiz:q${n}`, amount: XP_REWARDS.grammarCorrect });

describe('grammar XP: same daily rule as vocabulary, decided at the claim', () => {
  it('shows exactly what claiming then banks', async () => {
    const items = [grammarItem(1), grammarItem(2), grammarItem(3)];
    const shown = await previewActivityXPBatch(items, REPLAY_XP_FRACTION);
    const banked = await awardActivityXPBatch(items, REPLAY_XP_FRACTION, 'grammar');
    expect(shown).toBe(21);
    expect(banked).toBe(shown);
    expect(await getXP()).toBe(21);
  });

  it('pays the replay share for a question already paid today, and for a repeat inside one session', async () => {
    await awardActivityXPBatch([grammarItem(1)], REPLAY_XP_FRACTION, 'grammar');
    const replay = Math.round(XP_REWARDS.grammarCorrect * REPLAY_XP_FRACTION);
    expect(await previewActivityXPBatch([grammarItem(1)], REPLAY_XP_FRACTION)).toBe(replay);
    // q2 twice in one batch (e.g. a Game Mode restart): full once, then the replay share.
    const batch = [grammarItem(2), grammarItem(2)];
    expect(await previewActivityXPBatch(batch, REPLAY_XP_FRACTION)).toBe(XP_REWARDS.grammarCorrect + replay);
    expect(await awardActivityXPBatch(batch, REPLAY_XP_FRACTION, 'grammar')).toBe(XP_REWARDS.grammarCorrect + replay);
  });

  it('costs nothing to answer and leave without claiming: the question still pays in full later', async () => {
    // Answering marks the question as practised (for the daily count) but banks nothing.
    await markPracticeActivityToday(grammarItem(1).activityKey);
    expect(await hasActivityXpAwardedToday(grammarItem(1).activityKey)).toBe(false);
    expect(await previewActivityXPBatch([grammarItem(1)], REPLAY_XP_FRACTION)).toBe(XP_REWARDS.grammarCorrect);
  });

  it('still goes through the daily taper', async () => {
    const many = Array.from({ length: 150 }, (_, i) => grammarItem(i)); // 1050 XP asked
    const banked = await awardActivityXPBatch(many, REPLAY_XP_FRACTION, 'grammar');
    expect(banked).toBeLessThan(150 * XP_REWARDS.grammarCorrect);
    expect(banked).toBeGreaterThan(DAILY_XP_BANDS[0].upTo);
  });
});

describe('typing XP: a word already paid today earns the replay share, not 0', () => {
  const words = [{ english: 'cat', french: 'chat' }];

  const typeCat = async () => {
    const { result } = renderHook(() => useTypingGame(words, { lessonDifficulty: 2 } as any));
    act(() => result.current.setTypedAnswer('cat'));
    await act(async () => { await result.current.handleSubmit(); });
    return result;
  };

  it('pays full the first time today', async () => {
    const result = await typeCat();
    expect(result.current.sessionXp).toBeGreaterThan(0);
    expect(result.current.inlineMessage).not.toMatch(/replay/i);
  });

  it('pays the replay share once the word was paid today', async () => {
    const first = await typeCat();
    const full = first.current.sessionXp;
    await markWordXpAwardedToday('cat|chat');

    const result = await typeCat();
    expect(result.current.sessionXp).toBe(Math.round(full * getReplayXpFraction(2)));
    expect(result.current.sessionXp).toBeGreaterThan(0);
    expect(result.current.inlineMessage).toMatch(/replay/i);
  });
});

describe('full XP again only after FULL_XP_SPACING_DAYS days', () => {
  const dateDaysAgo = (daysAgo: number) => {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, '0')}-${`${date.getDate()}`.padStart(2, '0')}`;
  };
  const paidFull = (daysAgo: number, key: string) => {
    store[`PRACTICE_XP_AWARDED_${dateDaysAgo(daysAgo)}`] = JSON.stringify([key]);
  };
  const item = grammarItem(1);
  const replay = Math.round(XP_REWARDS.grammarCorrect * REPLAY_XP_FRACTION);

  it('is 3 days', () => {
    expect(FULL_XP_SPACING_DAYS).toBe(3);
  });

  it('pays the replay share the day after and two days after', async () => {
    paidFull(1, item.activityKey);
    expect(await previewActivityXPBatch([item], REPLAY_XP_FRACTION)).toBe(replay);
    for (const k of Object.keys(store)) delete store[k];
    paidFull(2, item.activityKey);
    expect(await previewActivityXPBatch([item], REPLAY_XP_FRACTION)).toBe(replay);
    expect(await awardActivityXPBatch([item], REPLAY_XP_FRACTION, 'grammar')).toBe(replay);
  });

  it('pays full again on the third day', async () => {
    paidFull(3, item.activityKey);
    expect(await previewActivityXPBatch([item], REPLAY_XP_FRACTION)).toBe(XP_REWARDS.grammarCorrect);
    expect(await awardActivityXPBatch([item], REPLAY_XP_FRACTION, 'grammar')).toBe(XP_REWARDS.grammarCorrect);
  });

  it('a replay does not restart the wait: full again 3 days after the last FULL payout', async () => {
    paidFull(2, item.activityKey);
    await awardActivityXPBatch([item], REPLAY_XP_FRACTION, 'grammar'); // replay today
    expect(store[`PRACTICE_XP_AWARDED_${dateDaysAgo(0)}`]).toBeUndefined();
  });

  it('typed words follow the same window', async () => {
    store[`TYPING_WORD_XP_AWARDED_${dateDaysAgo(2)}`] = JSON.stringify(['cat|chat']);
    const words = [{ english: 'cat', french: 'chat' }];
    const { result } = renderHook(() => useTypingGame(words, { lessonDifficulty: 2 } as any));
    act(() => result.current.setTypedAnswer('cat'));
    await act(async () => { await result.current.handleSubmit(); });
    expect(result.current.inlineMessage).toMatch(/replay/i);
  });

  it('keeps the window when cleaning old records, and drops what is older', async () => {
    paidFull(2, 'a');
    paidFull(3, 'b');
    await pruneOldDailyXPRecords();
    expect(store[`PRACTICE_XP_AWARDED_${dateDaysAgo(2)}`]).toBeDefined();
    expect(store[`PRACTICE_XP_AWARDED_${dateDaysAgo(3)}`]).toBeUndefined();
  });
});
