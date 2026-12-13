import { act, render, waitFor } from '@testing-library/react-native';
import { Dimensions, Platform } from 'react-native';
import { setNativeTabletWideLayout } from '../features/shared/responsiveLayout';

// A 1280 x 800 tablet held sideways.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 1280, height: 800, scale: 2, fontScale: 1 }),
}));

jest.mock('../features/vocabulary/useVocabularyGame', () => ({
  useVocabularyGame: () => ({
    gameState: {
      currentSet: 0,
      matchedPairs: [],
      selectedCard: null,
      totalScore: 0,
      timer: 0,
      bestTimeByCategory: {},
      hasCompletedOnce: false,
      consecutiveCorrect: 0,
      incorrectPair: null,
      hasAdvancedSet: false,
      isInputLocked: false,
      lastCompletionWasPersonalBest: false,
    },
    setGameState: jest.fn(),
    matchingGamePairs: { english: [], french: [] },
    initializeGameSet: jest.fn(),
    handleCardPress: jest.fn(),
    advanceToNextSet: jest.fn(),
    resetGameState: jest.fn(),
    startTimer: jest.fn(),
    stopTimer: jest.fn(),
    matchingSessionXp: 0,
    lastMatchingXpGain: 0,
    matchingReviewWords: [],
  }),
}));

jest.mock('../features/vocabulary/useTypingGame', () => ({
  ...jest.requireActual('../features/vocabulary/useTypingGame'),
  useTypingGame: () => ({
    typedAnswerStore: jest.requireActual('../features/vocabulary/useTypingGame').createTypedAnswerStore(),
    setTypedAnswer: jest.fn(),
    typingIndex: 0,
    typingFeedback: null,
    firstTryCount: 0,
    inlineMessage: '',
    feedback: '',
    feedbackEvent: null,
    handleSubmit: jest.fn(),
    xp: 0,
    sessionXp: 0,
    streak: 0,
    maxStreak: 0,
    level: 1,
    levelUpMessage: '',
    attempts: 0,
    totalAttempts: 0,
    correctAnswers: 0,
    reset: jest.fn(),
    goToNextWord: jest.fn(),
    goToPreviousWord: jest.fn(),
    canGoPrevious: false,
    canGoNext: true,
    isAdvancing: false,
    currentWord: { english: 'hello', french: 'bonjour' },
    totalWords: 2,
    isReviewMode: false,
    isSessionComplete: false,
    strictMode: false,
    difficultyByWord: {},
    reshuffleRemaining: jest.fn(),
    comboBonus: 0,
    requestHint: jest.fn(),
    currentHintCount: 0,
    currentHintText: '',
  }),
}));

jest.mock('../features/progress/xpStorage', () => ({
  markPracticeActivityToday: jest.fn(() => Promise.resolve()),
  getXP: jest.fn(() => Promise.resolve(0)),
}));

jest.mock('../features/progress/lastLessonStorage', () => ({
  saveLastLesson: jest.fn(() => Promise.resolve()),
}));

jest.mock('../features/vocabulary/flashcardProgressStorage', () => ({
  getLearnedFlashcardKeys: jest.fn(() => Promise.resolve(new Set<string>())),
  recordLearnedFlashcardToday: jest.fn(() => Promise.resolve()),
  saveLearnedFlashcardKeys: jest.fn(() => Promise.resolve()),
}));

jest.mock('../features/shared/soundEffects', () => ({
  BEST_SUCCESS_SOUND: null,
  BIG_SUCCESS_SOUND: null,
  SOUND_EFFECT_OPTIONS: {},
  SUCCESS_SOUND: null,
  replaySoundEffect: jest.fn(),
}));

jest.mock('../features/shared/apkPreview', () => ({
  getApkPreviewStatusBarInset: jest.fn(() => 0),
  isApkLayoutPreviewEnabled: jest.fn(() => false),
}));

const mockNavigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  dispatch: jest.fn(),
  setOptions: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
  canGoBack: jest.fn(() => true),
  pop: jest.fn(),
} as any;

const mockLesson = {
  id: 'test-vocab',
  title: 'Test Vocabulary',
  flashcards: [
    { english: 'hello', french: 'bonjour' },
    { english: 'goodbye', french: 'au revoir' },
  ],
};

const mockRoute = {
  key: 'VocabularyLesson-test',
  name: 'VocabularyLesson' as const,
  params: { lesson: mockLesson },
} as any;

import VocabularyLessonScreen from '../features/vocabulary/VocabularyLessonScreen';

describe('VocabularyLessonScreen on a sideways Android tablet with the wide layout', () => {
  const originalOS = Platform.OS;
  beforeEach(() => {
    (Platform as { OS: string }).OS = 'android';
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1280, height: 800, scale: 2, fontScale: 1 });
    setNativeTabletWideLayout(true);
  });
  afterEach(() => {
    (Platform as { OS: string }).OS = originalOS;
    jest.restoreAllMocks();
    setNativeTabletWideLayout(false);
  });

  it.each(['flashcards', 'matching', 'typing'] as const)('opens %s', async (initialMode) => {
    const route = { ...mockRoute, params: { ...mockRoute.params, initialMode } } as any;
    const { getByLabelText, getByText } = render(<VocabularyLessonScreen route={route} navigation={mockNavigation} />);
    await waitFor(() => expect(getByLabelText('Back to lesson')).toBeTruthy());
    // The wide layout puts the lesson options in a side panel, as on a computer.
    expect(getByText('Options')).toBeTruthy();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
  });
});
