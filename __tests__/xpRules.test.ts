import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';

jest.mock('../features/account/accountStorage', () => ({
  syncXPToCloudIfSignedIn: jest.fn(() => Promise.resolve()),
  queueCloudUploadJobIfSignedIn: jest.fn((_key: string, job: () => Promise<unknown>) => job()),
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
  awardTypingXPBatch,
  clearLocalXPProgress,
  getXP,
  hasActivityXpAwardedToday,
  markPracticeActivityToday,
  markWordXpAwardedToday,
  previewActivityXPBatch,
  previewTypingXPBatch,
  pruneOldDailyXPRecords,
} from '../features/progress/xpStorage';
import {
  XP_REWARDS,
  REPLAY_XP_FRACTION,
  FULL_XP_SPACING_DAYS,
  PERFECT_RUN_XP_MULTIPLIER,
  getGrammarAnswerXP,
  priceSessionXp,
} from '../features/progress/xpRewards';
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

const QUIZ = XP_REWARDS.grammarQuizCorrect;
const QUIZ_REPLAY = QUIZ * REPLAY_XP_FRACTION;
const grammarItem = (n: number) => ({ activityKey: `grammar:lesson:quiz:q${n}`, amount: QUIZ });

describe('one XP rule for every game', () => {
  it('is full, then a quarter on replay, full again after 3 days, and x1.5 for a perfect run', () => {
    expect(REPLAY_XP_FRACTION).toBe(0.25);
    expect(FULL_XP_SPACING_DAYS).toBe(3);
    expect(PERFECT_RUN_XP_MULTIPLIER).toBe(1.5);
  });

  it('has no daily cap: a long evening of fresh work pays in full', async () => {
    const many = Array.from({ length: 150 }, (_, i) => grammarItem(i));
    expect(await awardActivityXPBatch(many, { source: 'grammar' })).toBe(150 * QUIZ);
    expect(await getXP()).toBe(150 * QUIZ);
  });
});

describe('grammar pays by mode: longer exercises are worth more', () => {
  it('orders Quiz < Reorder < Translate < Fill, with Game Mode on top', () => {
    expect(getGrammarAnswerXP('quiz', false)).toBe(8);
    expect(getGrammarAnswerXP('reorder', false)).toBe(10);
    expect(getGrammarAnswerXP('translate', false)).toBe(11);
    expect(getGrammarAnswerXP('fill', false)).toBe(12);
    expect(getGrammarAnswerXP('quiz', true)).toBe(8 + XP_REWARDS.grammarGameModeBonus);
  });
});

describe('the perfect bonus goes on the whole session, replays included', () => {
  it('sums first, multiplies once, rounds once', () => {
    // Ten 10 XP words all redone: 25 XP, 38 with the bonus. Priced word by word and rounded
    // each time, small replay amounts can round to the same figure with or without the
    // bonus, so the "Perfect bonus" pill added nothing.
    const replays = Array.from({ length: 10 }, () => ({ amount: 10, replay: true }));
    expect(priceSessionXp(replays, false)).toBe(25);
    expect(priceSessionXp(replays, true)).toBe(38);
    expect(priceSessionXp([{ amount: 10, replay: false }, { amount: 10, replay: true }], true)).toBe(19);
  });

  it('typing: a perfect replay of a word list still shows a bonus', async () => {
    const items = [{ wordKey: 'a|a', amount: 9 }, { wordKey: 'b|b', amount: 9 }, { wordKey: 'c|c', amount: 9 }];
    for (const item of items) await markWordXpAwardedToday(item.wordKey);

    expect(await previewTypingXPBatch(items)).toBe(7); // 6.75
    expect(await previewTypingXPBatch(items, { perfect: true })).toBe(10); // 10.125
    expect(await awardTypingXPBatch(items, { perfect: true })).toBe(10);
    expect(await getXP()).toBe(10);
  });

  it('grammar: a perfect lesson pays x1.5 on the whole, including questions replayed at a quarter', async () => {
    await awardActivityXPBatch([grammarItem(1)], { source: 'grammar' });
    const items = [grammarItem(1), grammarItem(2)]; // 2 + 8 = 10, x1.5 = 15
    expect(await previewActivityXPBatch(items, { perfect: true })).toBe(15);
    expect(await awardActivityXPBatch(items, { perfect: true, source: 'grammar' })).toBe(15);
    expect(await getXP()).toBe(QUIZ + 15);
  });
});

describe('grammar XP: same rule as vocabulary, decided at the claim', () => {
  it('shows exactly what claiming then banks', async () => {
    const items = [grammarItem(1), grammarItem(2), grammarItem(3)];
    const shown = await previewActivityXPBatch(items);
    const banked = await awardActivityXPBatch(items, { source: 'grammar' });
    expect(shown).toBe(3 * QUIZ);
    expect(banked).toBe(shown);
    expect(await getXP()).toBe(3 * QUIZ);
  });

  it('pays the replay share for a question already paid, and for a repeat inside one session', async () => {
    await awardActivityXPBatch([grammarItem(1)], { source: 'grammar' });
    expect(await previewActivityXPBatch([grammarItem(1)])).toBe(QUIZ_REPLAY);
    // q2 twice in one batch (e.g. a Game Mode restart): full once, then the replay share.
    const batch = [grammarItem(2), grammarItem(2)];
    expect(await previewActivityXPBatch(batch)).toBe(QUIZ + QUIZ_REPLAY);
    expect(await awardActivityXPBatch(batch, { source: 'grammar' })).toBe(QUIZ + QUIZ_REPLAY);
  });

  it('costs nothing to answer and leave without claiming: the question still pays in full later', async () => {
    // Answering marks the question as practised (for the daily count) but banks nothing.
    await markPracticeActivityToday(grammarItem(1).activityKey);
    expect(await hasActivityXpAwardedToday(grammarItem(1).activityKey)).toBe(false);
    expect(await previewActivityXPBatch([grammarItem(1)])).toBe(QUIZ);
  });
});

describe('typing XP: a word already paid earns the replay share, not 0', () => {
  const words = [{ english: 'cat', french: 'chat' }];

  const typeCat = async () => {
    const { result } = renderHook(() => useTypingGame(words));
    act(() => result.current.setTypedAnswer('cat'));
    await act(async () => { await result.current.handleSubmit(); });
    return result;
  };

  it('pays full the first time', async () => {
    const result = await typeCat();
    expect(result.current.sessionXp).toBeGreaterThan(0);
    expect(result.current.inlineMessage).not.toMatch(/practised recently/i);
  });

  it('pays the replay share once the word was paid, and says so', async () => {
    const first = await typeCat();
    const full = first.current.sessionXp;
    await markWordXpAwardedToday('cat|chat');

    const result = await typeCat();
    expect(result.current.sessionXp).toBe(Math.round(full * REPLAY_XP_FRACTION));
    expect(result.current.sessionXp).toBeGreaterThan(0);
    expect(result.current.inlineMessage).toMatch(/practised recently/i);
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

  it('is 3 days', () => {
    expect(FULL_XP_SPACING_DAYS).toBe(3);
  });

  it('pays the replay share the day after and two days after', async () => {
    paidFull(1, item.activityKey);
    expect(await previewActivityXPBatch([item])).toBe(QUIZ_REPLAY);
    for (const k of Object.keys(store)) delete store[k];
    paidFull(2, item.activityKey);
    expect(await previewActivityXPBatch([item])).toBe(QUIZ_REPLAY);
    expect(await awardActivityXPBatch([item], { source: 'grammar' })).toBe(QUIZ_REPLAY);
  });

  it('pays full again on the third day', async () => {
    paidFull(3, item.activityKey);
    expect(await previewActivityXPBatch([item])).toBe(QUIZ);
    expect(await awardActivityXPBatch([item], { source: 'grammar' })).toBe(QUIZ);
  });

  it('a replay does not restart the wait: full again 3 days after the last FULL payout', async () => {
    paidFull(2, item.activityKey);
    await awardActivityXPBatch([item], { source: 'grammar' }); // replay today
    expect(store[`PRACTICE_XP_AWARDED_${dateDaysAgo(0)}`]).toBeUndefined();
  });

  it('typed words follow the same window', async () => {
    store[`TYPING_WORD_XP_AWARDED_${dateDaysAgo(2)}`] = JSON.stringify(['cat|chat']);
    const words = [{ english: 'cat', french: 'chat' }];
    const { result } = renderHook(() => useTypingGame(words));
    act(() => result.current.setTypedAnswer('cat'));
    await act(async () => { await result.current.handleSubmit(); });
    expect(result.current.inlineMessage).toMatch(/practised recently/i);
  });

  it('keeps the window when cleaning old records, and drops what is older', async () => {
    paidFull(2, 'a');
    paidFull(3, 'b');
    store[`DAILY_GRANTED_XP_${dateDaysAgo(0)}`] = '300'; // left by the old daily cap
    await pruneOldDailyXPRecords();
    expect(store[`PRACTICE_XP_AWARDED_${dateDaysAgo(2)}`]).toBeDefined();
    expect(store[`PRACTICE_XP_AWARDED_${dateDaysAgo(3)}`]).toBeUndefined();
    expect(store[`DAILY_GRANTED_XP_${dateDaysAgo(0)}`]).toBeUndefined();
  });
});
