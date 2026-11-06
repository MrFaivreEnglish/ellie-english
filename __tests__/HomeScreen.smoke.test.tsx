import { act, render } from '@testing-library/react-native';

const mockSession: { current: unknown } = { current: null };

jest.mock('../features/account/AccountContext', () => ({
  useAccount: () => ({
    isConfigured: true,
    isLoading: false,
    isSyncing: false,
    syncStatus: 'idle',
    session: mockSession.current,
    error: null,
    lastSyncAt: null,
    signIn: jest.fn(),
    createAccount: jest.fn(),
    syncNow: jest.fn(),
    accountAvatarColorId: null,
    accountAvatarId: null,
    updateAccountDisplayName: jest.fn(),
    updateAccountAvatarColor: jest.fn(),
    updateAccountAvatar: jest.fn(),
    clearError: jest.fn(),
  }),
}));

jest.mock('../features/progress/xpStorage', () => ({
  getXP: jest.fn(() => Promise.resolve(0)),
  addXP: jest.fn(() => Promise.resolve()),
  markPracticeActivityToday: jest.fn(() => Promise.resolve()),
}));

jest.mock('../features/progress/streakStorage', () => ({
  getStreak: jest.fn(() => Promise.resolve({ currentStreak: 0, longestStreak: 0, lastPracticeDate: '' })),
}));

jest.mock('../features/vocabulary/flashcardProgressStorage', () => ({
  getLearnedFlashcardSummary: jest.fn(() => Promise.resolve({ totalLearned: 0, lessonCount: 0, learnedToday: 0 })),
}));

jest.mock('../features/grammar/grammarProgressStorage', () => ({
  getGrammarProgressSummary: jest.fn(() => Promise.resolve({ totalCorrectAnswers: 0, lessonCount: 0, correctToday: 0 })),
}));

jest.mock('../features/progress/lastLessonStorage', () => ({
  getLastLesson: jest.fn(() => Promise.resolve(null)),
  saveLastLesson: jest.fn(() => Promise.resolve()),
}));

jest.mock('../features/account/AccountAvatar', () => {
  const React = require('react');
  const { View } = require('react-native');
  return () => React.createElement(View, null);
});

import HomeScreen from '../features/home/HomeScreen';
import { getLastLesson } from '../features/progress/lastLessonStorage';

const mockGetCustomVocabularyLessons = jest.fn((): Promise<any[]> => Promise.resolve([]));
jest.mock('../features/lessons/customLessonStorage', () => ({
  getCustomVocabularyLessons: () => mockGetCustomVocabularyLessons(),
}));

describe('HomeScreen', () => {
  beforeEach(() => {
    mockSession.current = null;
  });

  it('offers the leaderboard only to a student with an account connected', async () => {
    const signedOut = render(<HomeScreen />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(signedOut.queryByLabelText('Open the leaderboard')).toBeNull();
    signedOut.unmount();

    mockSession.current = { token: 't', user: { id: 'me', username: 'me', displayName: 'me', xp: 0 } };
    const signedIn = render(<HomeScreen />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(signedIn.getByLabelText('Open the leaderboard')).toBeTruthy();
  });

  it('renders without crashing', async () => {
    const { getAllByText } = render(<HomeScreen />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getAllByText(/grammar|vocabulary|lessons|home/i).length).toBeGreaterThan(0);
  });

  it('offers Continue for a lesson added through Studio, not only for built-in ones', async () => {
    jest.mocked(getLastLesson).mockResolvedValue({ type: 'vocabulary', lessonId: 'pack-1791285057685', title: 'Dogs', savedAt: 1 });
    mockGetCustomVocabularyLessons.mockResolvedValue([
      { id: 'pack-1791285057685', title: 'Dogs', category: 'Class lessons', flashcards: [{ english: 'dog', french: 'chien' }], isCustom: true },
    ]);
    const { findByText } = render(<HomeScreen />);
    expect(await findByText('Dogs')).toBeTruthy();
  });

  it('offers Continue for a built-in lesson as before', async () => {
    mockGetCustomVocabularyLessons.mockResolvedValue([]);
    jest.mocked(getLastLesson).mockResolvedValue({ type: 'vocabulary', lessonId: '47', title: 'Colours', savedAt: 1 });
    const { findByText } = render(<HomeScreen />);
    expect(await findByText('Colours')).toBeTruthy();
  });

  it('offers no Continue for a lesson that no longer exists', async () => {
    mockGetCustomVocabularyLessons.mockResolvedValue([]);
    jest.mocked(getLastLesson).mockResolvedValue({ type: 'vocabulary', lessonId: 'pack-gone', title: 'Vanished lesson', savedAt: 1 });
    const { queryByText } = render(<HomeScreen />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(queryByText('Vanished lesson')).toBeNull();
  });

  it('shows the four practice tiles', async () => {
    jest.mocked(getLastLesson).mockResolvedValue(null);
    const { getByLabelText } = render(<HomeScreen />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getByLabelText('Grammar')).toBeTruthy();
    expect(getByLabelText('Settings')).toBeTruthy();
  });
});
