import { act, renderHook } from '@testing-library/react-native';
import { useGrammarAnswerController } from '../features/grammar/useGrammarAnswerController';

let releaseSave: (message: string) => void = () => {};

jest.mock('../features/shared/haptics', () => ({
  triggerSuccessHaptic: jest.fn(),
  triggerWarningHaptic: jest.fn(),
}));
jest.mock('../features/progress/xpStorage', () => ({
  hasActivityXpAwardedToday: jest.fn(() => Promise.resolve(false)),
  markPracticeActivityToday: jest.fn(() => Promise.resolve()),
}));
jest.mock('../features/grammar/grammarProgressStorage', () => ({
  getGrammarLessonProgressKey: () => 'lesson',
  recordGrammarCorrectAnswer: jest.fn(() => new Promise<string>((resolve) => { releaseSave = resolve; })),
}));

describe('useGrammarAnswerController', () => {
  it('shows the success card without waiting for the answer to be saved, and moves on only once it is', async () => {
    const dispatchSession = jest.fn();
    let hideCard: () => void = () => {};
    const showSuccessFeedback = jest.fn(async (options: { onHidden: () => void }) => {
      hideCard = options.onHidden;
    });
    const { result } = renderHook(() => useGrammarAnswerController({
      lesson: { title: 'Present simple' } as never,
      exerciseMode: 'quiz',
      selectedQuestions: [{ question: 'She ___ tea.', answer: 'drinks' } as never, { question: 'x', answer: 'y' } as never],
      currentQuestionIndex: 0,
      userAnswer: '',
      isGameMode: false,
      lives: 3,
      pendingXp: [],
      isGrammarSpeechEnabled: false,
      activeContentRef: { current: null },
      containerRef: { current: null },
      fallbackTop: 0,
      fallbackHeight: 100,
      dispatchSession,
      playSuccess: jest.fn(),
      speakAnswer: jest.fn(),
      scheduleTimer: jest.fn(),
      showSuccessFeedback: showSuccessFeedback as never,
    }));

    let answered: Promise<void> = Promise.resolve();
    act(() => {
      answered = result.current.handleAnswer('drinks');
    });

    expect(showSuccessFeedback).toHaveBeenCalledTimes(1);
    hideCard();
    await act(async () => { await Promise.resolve(); });
    expect(dispatchSession).not.toHaveBeenCalledWith({ type: 'FINISH_CORRECT_ANSWER' });

    await act(async () => {
      releaseSave('saved');
      await answered;
    });
    const types = dispatchSession.mock.calls.map(([action]) => action.type);
    expect(types).toEqual(['START_ANSWER', 'SAVE_CORRECT_ANSWER', 'FINISH_CORRECT_ANSWER']);
  });
});
