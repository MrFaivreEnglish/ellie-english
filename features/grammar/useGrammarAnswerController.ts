import { useCallback, type Dispatch, type RefObject } from 'react';
import type { View } from 'react-native';

import type { GrammarLesson } from '../../types/lessonTypes';
import { hasActivityXpAwardedToday, markPracticeActivityToday } from '../progress/xpStorage';
import { getGrammarAnswerXP, REPLAY_XP_FRACTION } from '../progress/xpRewards';
import { triggerSuccessHaptic, triggerWarningHaptic } from '../shared/haptics';
import {
  getGrammarLessonProgressKey,
  recordGrammarCorrectAnswer,
} from './grammarProgressStorage';
import type { Exercise, ExerciseMode } from './grammarExercises/GrammarExerciseUtils';
import type { GrammarPendingXp, GrammarSessionAction } from './grammarSessionReducer';
import type { ShowGrammarFeedback } from './useGrammarFeedback';
import type { ScheduleGrammarQuizTimer } from './useGrammarQuizTimers';

const ANSWER_SPEECH_DELAY_MS = 350;
// Long enough to hear the answer read aloud before the next question.
const SPOKEN_ANSWER_HOLD_MS = 1300;

interface GrammarAnswerControllerOptions {
  lesson: GrammarLesson;
  exerciseMode: ExerciseMode;
  selectedQuestions: Exercise[];
  currentQuestionIndex: number;
  userAnswer: string;
  isGameMode: boolean;
  lives: number;
  pendingXp: GrammarPendingXp[];
  isGrammarSpeechEnabled: boolean;
  activeContentRef: RefObject<View | null>;
  containerRef: RefObject<View | null>;
  fallbackTop: number;
  fallbackHeight: number;
  dispatchSession: Dispatch<GrammarSessionAction>;
  playSuccess: () => void;
  speakAnswer: (text: string, options: { rate: number; pitch: number }) => void;
  scheduleTimer: ScheduleGrammarQuizTimer;
  showSuccessFeedback: ShowGrammarFeedback;
}

/**
 * Coordinates answer-domain behavior without knowing how the quiz is laid
 * out or rendered. The screen supplies the measurement refs and side-effect
 * adapters; this hook owns correctness, persistence, XP, lives, and advance.
 */
export const useGrammarAnswerController = ({
  lesson,
  exerciseMode,
  selectedQuestions,
  currentQuestionIndex,
  userAnswer,
  isGameMode,
  lives,
  pendingXp,
  isGrammarSpeechEnabled,
  activeContentRef,
  containerRef,
  fallbackTop,
  fallbackHeight,
  dispatchSession,
  playSuccess,
  speakAnswer,
  scheduleTimer,
  showSuccessFeedback,
}: GrammarAnswerControllerOptions) => {
  const handleAnswer = useCallback(async (option: string) => {
    if (userAnswer !== '') return;
    const current = selectedQuestions[currentQuestionIndex];
    if (!current) return;

    dispatchSession({ type: 'START_ANSWER', answer: option });
    const isTrueFalse = typeof current.answer === 'boolean';
    const isCorrect = isTrueFalse
      ? (option === 'True') === current.answer
      : option === current.answer;

    if (!isCorrect) {
      triggerWarningHaptic();
      dispatchSession({ type: 'MARK_INCORRECT', marker: option });
      if (isGameMode && lives <= 1) {
        scheduleTimer('gameOver', () => {
          dispatchSession({ type: 'RESET_AFTER_GAME_OVER' });
        }, 10000);
      }
      scheduleTimer('incorrect', () => {
        dispatchSession({ type: 'CLEAR_INCORRECT', clearUserAnswer: true });
      }, 1100);
      return;
    }

    triggerSuccessHaptic();
    // Fires alongside the haptic, before any persistence: the storage round trips below
    // are slow enough on device that waiting for them made the sound lag the answer.
    if (currentQuestionIndex < selectedQuestions.length - 1) playSuccess();

    const lessonProgressKey = getGrammarLessonProgressKey(current.sourceLesson ?? lesson);
    const answerProgressKey = `${exerciseMode}:${current.question}:${String(current.answer)}`;

    const activityKey = `grammar:${lessonProgressKey}:${answerProgressKey}`;
    void markPracticeActivityToday(activityKey);
    // saveMessage is the lesson's progress (first time ever right, or reviewed); XP follows the
    // same rule as vocabulary instead: full unless paid full in the last few days
    // (FULL_XP_SPACING_DAYS), the replay share otherwise
    // (also for a question met again in this session, e.g. after a Game Mode restart).
    // The success card does not wait for these storage round trips; the next question does.
    const saved = Promise.all([
      recordGrammarCorrectAnswer(lessonProgressKey, answerProgressKey),
      hasActivityXpAwardedToday(activityKey),
    ]).then(([saveMessage, alreadyPaidToday]) => {
      const baseXpGain = getGrammarAnswerXP(exerciseMode, isGameMode);
      const isReplay = alreadyPaidToday || pendingXp.some((item) => item.activityKey === activityKey);
      const xpGain = isReplay ? Math.round(baseXpGain * REPLAY_XP_FRACTION) : baseXpGain;

      // XP is only persisted to the account once the lesson is actually completed
      // (see GrammarQuiz's completion effect), not per answer, so quitting mid-lesson
      // doesn't bank partial XP. grammarSessionXp still accumulates for the in-session display.
      dispatchSession({
        type: 'SAVE_CORRECT_ANSWER',
        saveMessage,
        xpGain,
        pending: { activityKey, amount: baseXpGain },
      });
    });

    if (isGrammarSpeechEnabled && typeof current.answer === 'string' && current.answer.trim()) {
      const answerText = current.answer.trim();
      scheduleTimer('speech', () => {
        speakAnswer(answerText, { rate: 0.88, pitch: 1.0 });
      }, ANSWER_SPEECH_DELAY_MS);
    }

    await showSuccessFeedback({
      activeContentRef,
      containerRef,
      fallbackTop,
      fallbackHeight,
      holdMs: isGrammarSpeechEnabled ? SPOKEN_ANSWER_HOLD_MS : undefined,
      onHidden: () => {
        void saved.then(() => dispatchSession({ type: 'FINISH_CORRECT_ANSWER' }));
      },
    });
    await saved;
  }, [
    activeContentRef,
    containerRef,
    currentQuestionIndex,
    dispatchSession,
    exerciseMode,
    fallbackHeight,
    fallbackTop,
    isGameMode,
    isGrammarSpeechEnabled,
    lesson,
    lives,
    pendingXp,
    playSuccess,
    scheduleTimer,
    selectedQuestions,
    showSuccessFeedback,
    speakAnswer,
    userAnswer,
  ]);

  const handleExerciseIncorrect = useCallback((marker: string) => {
    triggerWarningHaptic();
    dispatchSession({ type: 'MARK_INCORRECT', marker });
    if (isGameMode && lives <= 1) {
      scheduleTimer('gameOver', () => {
        dispatchSession({ type: 'RESET_AFTER_GAME_OVER' });
      }, 10000);
    }
    scheduleTimer('incorrect', () => {
      dispatchSession({ type: 'CLEAR_INCORRECT', clearUserAnswer: false });
    }, 1100);
  }, [dispatchSession, isGameMode, lives, scheduleTimer]);

  return { handleAnswer, handleExerciseIncorrect };
};
