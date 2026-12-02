import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockUnlocked = new Set<string>();
jest.mock('../features/progress/modeUnlockStorage', () => ({
  isModeUnlocked: jest.fn((mode: string, scope: string) => Promise.resolve(mockUnlocked.has(`${mode}:${scope}`))),
  unlockMode: jest.fn((mode: string, scope: string) => {
    const key = `${mode}:${scope}`;
    const isNew = !mockUnlocked.has(key);
    mockUnlocked.add(key);
    return Promise.resolve(isNew);
  }),
}));

const mockBests: Record<string, number> = {};
const mockSaveBest = jest.fn((key: string, timeMs: number) => {
  mockBests[key] = timeMs;
  return Promise.resolve();
});
jest.mock('../features/vocabulary/vocabularyTimerStorage', () => ({
  getVocabularyTimerBests: jest.fn(() => Promise.resolve({ ...mockBests })),
  saveVocabularyTimerBest: (key: string, timeMs: number) => mockSaveBest(key, timeMs),
}));

const mockAwardBonus = jest.fn((_key: string, amount: number) => Promise.resolve(amount));
jest.mock('../features/progress/xpStorage', () => ({
  previewActivityXPOnceToday: jest.fn((_key: string, amount: number) => Promise.resolve(amount)),
  awardActivityXPOnceToday: (key: string, amount: number) => mockAwardBonus(key, amount),
}));

import { useTypingTimerMode } from '../features/vocabulary/useTypingTimerMode';

type Props = { isActive: boolean; isSessionComplete: boolean; sessionKey: number; saveRecords: boolean };

const start = (overrides: Partial<Props> = {}) => {
  const onRestart = jest.fn();
  const hook = renderHook(
    (props: Props) => useTypingTimerMode({ lessonIdentity: 'lesson-1', categoryKey: 'lesson-1', onRestart, ...props }),
    { initialProps: { isActive: true, isSessionComplete: false, sessionKey: 0, saveRecords: true, ...overrides } }
  );
  return { ...hook, onRestart };
};

let clock = 1_000_000;

beforeEach(() => {
  mockUnlocked.clear();
  Object.keys(mockBests).forEach((key) => delete mockBests[key]);
  mockSaveBest.mockClear();
  mockAwardBonus.mockClear();
  clock = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Timer Mode in the Write game', () => {
  it('is locked until Write has been finished once in the lesson, then announced', async () => {
    const { result, rerender } = start();
    await waitFor(() => expect(result.current.available).toBe(false));
    expect(result.current.toggle).toBeNull();

    rerender({ isActive: true, isSessionComplete: true, sessionKey: 0, saveRecords: true });
    await waitFor(() => expect(result.current.available).toBe(true));
    expect(result.current.banner?.kind).toBe('unlock');
    expect(result.current.finalMs).toBeNull();

    rerender({ isActive: true, isSessionComplete: false, sessionKey: 1, saveRecords: true });
    await waitFor(() => expect(result.current.toggle).not.toBeNull());
    expect(result.current.banner).toBeNull();
  });

  it('times a run from its start to its last word and keeps a first best without a bonus', async () => {
    mockUnlocked.add('vocabTypingTimer:lesson-1');
    const { result, rerender, onRestart } = start();
    await waitFor(() => expect(result.current.toggle).not.toBeNull());

    act(() => result.current.toggle!.onPress());
    expect(onRestart).toHaveBeenCalledTimes(1);
    expect(result.current.on).toBe(true);
    expect(result.current.startedAt).toBe(1_000_000);

    clock += 42_000;
    rerender({ isActive: true, isSessionComplete: true, sessionKey: 0, saveRecords: true });
    await waitFor(() => expect(result.current.finalMs).toBe(42_000));
    expect(result.current.isPersonalBest).toBe(true);
    expect(result.current.banner?.kind).toBe('record');
    expect(mockSaveBest).toHaveBeenCalledWith('typing:lesson-1', 42_000);
    expect(result.current.bonusXp).toBe(0);
    expect(await result.current.claimBonus()).toBe(0);
  });

  it('pays the record bonus once when an existing best is beaten', async () => {
    mockUnlocked.add('vocabTypingTimer:lesson-1');
    mockBests['typing:lesson-1'] = 60_000;
    const { result, rerender } = start();
    await waitFor(() => expect(result.current.bestMs).toBe(60_000));
    await waitFor(() => expect(result.current.toggle).not.toBeNull());

    act(() => result.current.toggle!.onPress());
    clock += 50_000;
    rerender({ isActive: true, isSessionComplete: true, sessionKey: 0, saveRecords: true });

    await waitFor(() => expect(result.current.bonusXp).toBe(12));
    expect(result.current.banner?.message).toContain('1:00');
    let claimed = 0;
    await act(async () => {
      claimed = await result.current.claimBonus();
    });
    expect(claimed).toBe(12);
    await act(async () => {
      claimed = await result.current.claimBonus();
    });
    expect(claimed).toBe(0);
    expect(mockAwardBonus).toHaveBeenCalledTimes(1);
  });

  it('keeps the best when the run is slower', async () => {
    mockUnlocked.add('vocabTypingTimer:lesson-1');
    mockBests['typing:lesson-1'] = 30_000;
    const { result, rerender } = start();
    await waitFor(() => expect(result.current.bestMs).toBe(30_000));
    await waitFor(() => expect(result.current.toggle).not.toBeNull());

    act(() => result.current.toggle!.onPress());
    clock += 45_000;
    rerender({ isActive: true, isSessionComplete: true, sessionKey: 0, saveRecords: true });

    await waitFor(() => expect(result.current.finalMs).toBe(45_000));
    expect(result.current.isPersonalBest).toBe(false);
    expect(result.current.bestMs).toBe(30_000);
    expect(result.current.banner).toBeNull();
    expect(mockSaveBest).not.toHaveBeenCalled();
  });

  it('restarts the clock when the words are dealt again or the sheet is reopened', async () => {
    mockUnlocked.add('vocabTypingTimer:lesson-1');
    const { result, rerender } = start();
    await waitFor(() => expect(result.current.toggle).not.toBeNull());
    act(() => result.current.toggle!.onPress());

    clock += 20_000;
    rerender({ isActive: true, isSessionComplete: false, sessionKey: 1, saveRecords: true });
    expect(result.current.startedAt).toBe(1_020_000);

    rerender({ isActive: false, isSessionComplete: false, sessionKey: 1, saveRecords: true });
    expect(result.current.startedAt).toBeNull();

    clock += 5_000;
    rerender({ isActive: true, isSessionComplete: false, sessionKey: 1, saveRecords: true });
    expect(result.current.startedAt).toBe(1_025_000);
  });

  it('does not save a record when record saving is switched off', async () => {
    mockUnlocked.add('vocabTypingTimer:lesson-1');
    const { result, rerender } = start({ saveRecords: false });
    await waitFor(() => expect(result.current.toggle).not.toBeNull());
    act(() => result.current.toggle!.onPress());

    clock += 10_000;
    rerender({ isActive: true, isSessionComplete: true, sessionKey: 0, saveRecords: false });
    await waitFor(() => expect(result.current.finalMs).toBe(10_000));
    expect(mockSaveBest).not.toHaveBeenCalled();
  });
});
