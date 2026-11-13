// One answered item — a grammar question, a typed word, a matched pair — is worth roughly
// the same everywhere, so no single mode is the "efficient" one to farm. Bonuses modulate
// that base; they must never dominate it (the typing stack used to be worth 2.4x its own
// base, making typing pay ~3x what a grammar question did for comparable effort).
export const XP_REWARDS = {
  // Multiple choice is recognition; building a sentence from chips takes longer, and Fill
  // (typed by hand) longest of all, so the grammar modes pay in that order. The steps are
  // kept small so no single mode decides the weekly leaderboard on its own.
  grammarQuizCorrect: 8,
  grammarReorderCorrect: 10,
  grammarTranslateCorrect: 11,
  grammarFillCorrect: 12,
  grammarGameModeBonus: 3,

  // Typing is production rather than recognition, so it sits slightly above a quiz answer.
  vocabularyTypingCorrect: 6,
  vocabularyTypingFirstTryBonus: 2,
  vocabularyTypingStrictModeBonus: 1,
  vocabularyTypingReviewBonus: 1,

  vocabularyMatchingCleanPair: 4,
  vocabularyMatchingRetryPair: 2,
  vocabularyMatchingTimerCleanPair: 6,
  vocabularyMatchingTimerRetryPair: 2,
  vocabularyMatchingTimerBestBonus: 12,

  flashcardLearned: 0,
  pronunciationPractice: 0,
} as const;

export type GrammarXpMode = 'quiz' | 'fill' | 'reorder' | 'translate';

export const getGrammarAnswerXP = (mode: GrammarXpMode, isGameMode: boolean) => {
  const base = mode === 'fill'
    ? XP_REWARDS.grammarFillCorrect
    : mode === 'translate'
      ? XP_REWARDS.grammarTranslateCorrect
      : mode === 'reorder'
        ? XP_REWARDS.grammarReorderCorrect
        : XP_REWARDS.grammarQuizCorrect;

  return base + (isGameMode ? XP_REWARDS.grammarGameModeBonus : 0);
};

// Applied to a session/round's earned XP when it's completed with zero mistakes,
// across Grammar (Quiz/Fill/Reorder/Translate) and Vocabulary (Typing/Matching).
export const PERFECT_RUN_XP_MULTIPLIER = 1.5;

// The XP rule, the same in every game, so a student can predict what an exercise pays:
// an item (grammar question, typed word, matched pair, Rush round) pays full XP the first
// time, then this share when redone within FULL_XP_SPACING_DAYS ("a quarter when I redo
// it"). There is no daily cap on top: fresh work always pays in full.
export const REPLAY_XP_FRACTION = 0.25;

// Full again once this many days have passed: done on Monday, it pays full again on
// Thursday. Rewards revising a lesson a few days later instead of grinding the same easy
// lesson every day. 1 would mean "full again every day".
export const FULL_XP_SPACING_DAYS = 3;

export type SessionXpItem = { amount: number; replay: boolean };

/**
 * What a finished session is worth: full items plus the replay share of repeated ones,
 * then the perfect-run bonus on the whole, rounded once at the end. Rounding each item on
 * its own made the bonus disappear on replays (a 10 XP word at a quarter is 2 or 3 XP
 * whether or not the run was perfect), so the pill said "Perfect bonus" and added nothing.
 */
export const priceSessionXp = (items: SessionXpItem[], perfect: boolean) => {
  let total = 0;
  for (const item of items) {
    const amount = Number.isFinite(item.amount) ? Math.max(0, Math.floor(item.amount)) : 0;
    total += item.replay ? amount * REPLAY_XP_FRACTION : amount;
  }

  return Math.round(perfect ? total * PERFECT_RUN_XP_MULTIPLIER : total);
};

export type TypingComboReward = {
  streak: number;
  bonus: number;
  label: string;
};

export const TYPING_COMBO_XP_REWARDS: TypingComboReward[] = [
  { streak: 10, bonus: 4, label: 'Unstoppable combo' },
  { streak: 7, bonus: 3, label: 'Huge combo' },
  { streak: 5, bonus: 2, label: 'Great combo' },
  { streak: 3, bonus: 1, label: 'Combo started' },
];

export const getTypingComboReward = (streak: number): TypingComboReward =>
  TYPING_COMBO_XP_REWARDS.find((reward) => streak >= reward.streak) ?? { streak: 0, bonus: 0, label: '' };

export const getTypingAnswerXP = ({
  attempts,
  streak,
  isStrictMode,
  isReviewMode,
}: {
  attempts: number;
  streak: number;
  isStrictMode: boolean;
  isReviewMode: boolean;
}) => {
  const comboReward = getTypingComboReward(streak);
  const firstTryBonus = attempts === 1 ? XP_REWARDS.vocabularyTypingFirstTryBonus : 0;
  const strictBonus = isStrictMode ? XP_REWARDS.vocabularyTypingStrictModeBonus : 0;
  const reviewBonus = isReviewMode ? XP_REWARDS.vocabularyTypingReviewBonus : 0;
  const xpGain =
    XP_REWARDS.vocabularyTypingCorrect +
    firstTryBonus +
    strictBonus +
    reviewBonus +
    comboReward.bonus;

  return {
    xpGain,
    comboReward,
    firstTryBonus,
    strictBonus,
    reviewBonus,
  };
};
