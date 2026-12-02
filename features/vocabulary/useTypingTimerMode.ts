import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isModeUnlocked, unlockMode } from '../progress/modeUnlockStorage';
import { XP_REWARDS } from '../progress/xpRewards';
import { awardActivityXPOnceToday, previewActivityXPOnceToday } from '../progress/xpStorage';
import type { ModeToggle } from '../shared/ModeToggleChip';
import type { SessionResultBanner } from './VocabularyCompletionModal';
import { getVocabularyTimerBests, saveVocabularyTimerBest } from './vocabularyTimerStorage';

// Timer Mode for the Write game. It works like the one in Match: finishing Write once in a lesson
// unlocks it there, a button next to the progress bar switches it on for the visit, the clock runs
// from the first word to the last, and the best time per lesson is kept. Beating a best pays a bonus.

// Bests share the storage of the matching ones; the prefix keeps the two games apart.
export const buildTypingTimerBestKey = (categoryKey: string) => `typing:${categoryKey}`;

// Keyed on the lesson alone, like the matching bonus: beating a record pays in full once a day,
// not again for every second shaved off.
const buildTypingTimerBonusKey = (categoryKey: string) => `vocabulary:typing-timer-best:${categoryKey}`;

export const formatTimerMs = (ms: number) => {
  const safeMs = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(safeMs / 60000);
  const seconds = Math.floor((safeMs % 60000) / 1000);
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
};

const formatDelta = (ms: number) => {
  const seconds = Math.max(0, ms) / 1000;
  return seconds >= 10 ? `${Math.round(seconds)}s` : `${seconds.toFixed(1)}s`;
};

type Options = {
  lessonIdentity: string;
  categoryKey: string;
  // The Write sheet is open.
  isActive: boolean;
  isSessionComplete: boolean;
  // Changes whenever the words are dealt again (shuffle, another category), which restarts the clock.
  sessionKey: unknown;
  saveRecords: boolean;
  // Deals the words again and starts a new session.
  onRestart: () => void;
};

export type TypingTimerState = {
  on: boolean;
  // When the running clock started; null while it is not running.
  startedAt: number | null;
  // The time of the session that has just finished, in Timer Mode.
  finalMs: number | null;
  bestMs: number | null;
  isPersonalBest: boolean;
  // Unlocked on this lesson: the end screen offers it.
  available: boolean;
  // The button next to the progress bar; null while Timer Mode is locked or the session is over.
  toggle: ModeToggle | null;
  banner: SessionResultBanner | null;
  // What beating the record adds to the claim, already priced.
  bonusXp: number;
  claimBonus: () => Promise<number>;
  startTimedRun: () => void;
};

type Result = { finalMs: number; isPersonalBest: boolean; previousBest: number | null };

export function useTypingTimerMode({
  lessonIdentity,
  categoryKey,
  isActive,
  isSessionComplete,
  sessionKey,
  saveRecords,
  onRestart,
}: Options): TypingTimerState {
  const [available, setAvailable] = useState(false);
  const [on, setOn] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [bestMs, setBestMs] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const [bonusXp, setBonusXp] = useState(0);

  const startedAtRef = useRef<number | null>(null);
  const completionHandledRef = useRef(false);
  const bonusClaimedRef = useRef(false);
  const bestKey = buildTypingTimerBestKey(categoryKey);
  const bonusKey = buildTypingTimerBonusKey(categoryKey);

  useEffect(() => {
    let active = true;
    setAvailable(false);
    setOn(false);
    void isModeUnlocked('vocabTypingTimer', lessonIdentity)
      .then((unlocked) => {
        if (active) setAvailable(unlocked);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [lessonIdentity]);

  useEffect(() => {
    let active = true;
    setBestMs(null);
    if (!saveRecords) return undefined;

    void getVocabularyTimerBests().then((bests) => {
      const best = bests[bestKey];
      if (active) setBestMs(typeof best === 'number' && best > 0 ? best : null);
    });
    return () => { active = false; };
  }, [bestKey, saveRecords]);

  // The clock runs from the moment a session starts in Timer Mode until its last word. Leaving the
  // sheet stops it; coming back starts a new session, so a run cannot be paused to think.
  useEffect(() => {
    if (on && isActive && !isSessionComplete) {
      startedAtRef.current = Date.now();
      setStartedAt(startedAtRef.current);
    } else if (!on || !isActive) {
      startedAtRef.current = null;
      setStartedAt(null);
    }
  }, [on, isActive, isSessionComplete, sessionKey]);

  useEffect(() => {
    if (!isSessionComplete) {
      completionHandledRef.current = false;
      bonusClaimedRef.current = false;
      setResult(null);
      setJustUnlocked(false);
      setBonusXp(0);
      return;
    }
    if (completionHandledRef.current) return;
    completionHandledRef.current = true;

    const started = startedAtRef.current;
    const timed = on && started != null;

    void unlockMode('vocabTypingTimer', lessonIdentity)
      .then((isNewUnlock) => {
        setAvailable(true);
        if (isNewUnlock && !timed) setJustUnlocked(true);
      })
      .catch(() => {});

    if (!timed) return;

    const finalMs = Math.max(1, Date.now() - started);
    const previousBest = bestMs;
    const isPersonalBest = previousBest == null || finalMs < previousBest;

    if (isPersonalBest) {
      setBestMs(finalMs);
      if (saveRecords) void saveVocabularyTimerBest(bestKey, finalMs);
    }
    setResult({ finalMs, isPersonalBest, previousBest });

    // A first time on the board sets the record; only beating one pays the bonus.
    if (previousBest != null && isPersonalBest) {
      void previewActivityXPOnceToday(bonusKey, XP_REWARDS.vocabularyTypingTimerBestBonus)
        .then(setBonusXp)
        .catch(() => {});
    }
    // Only a session ending is handled here; the other values are read as they are at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSessionComplete]);

  const claimBonus = useCallback(async () => {
    if (bonusClaimedRef.current) return 0;
    if (!result?.isPersonalBest || result.previousBest == null) return 0;
    bonusClaimedRef.current = true;
    return awardActivityXPOnceToday(bonusKey, XP_REWARDS.vocabularyTypingTimerBestBonus, 'vocabulary');
  }, [bonusKey, result]);

  const startTimedRun = useCallback(() => {
    setOn(true);
    onRestart();
  }, [onRestart]);

  const toggle = useMemo<ModeToggle | null>(() => {
    if (!available || isSessionComplete) return null;
    return {
      label: 'Timer Mode',
      icon: 'timer',
      active: on,
      // Either way is a new run: words typed in practice must not count toward a timed one.
      onPress: () => {
        setOn((current) => !current);
        onRestart();
      },
    };
  }, [available, isSessionComplete, on, onRestart]);

  const banner = useMemo<SessionResultBanner | null>(() => {
    if (result?.isPersonalBest) {
      const { previousBest, finalMs } = result;
      return {
        kind: 'record',
        kicker: 'New record',
        emoji: '⏱️',
        label: 'New Best Time!',
        message: previousBest != null
          ? `You beat your old best of ${formatTimerMs(previousBest)} by ${formatDelta(previousBest - finalMs)}.`
          : 'First time on the board for this lesson.',
      };
    }

    if (justUnlocked) {
      return {
        kind: 'unlock',
        emoji: '⏱️',
        label: 'Timer Mode',
        message: 'Race the clock on this lesson for bonus XP.',
      };
    }

    return null;
  }, [justUnlocked, result]);

  return {
    on,
    startedAt,
    finalMs: result?.finalMs ?? null,
    bestMs,
    isPersonalBest: !!result?.isPersonalBest,
    available,
    toggle,
    banner,
    bonusXp,
    claimBonus,
    startTimedRun,
  };
}
