import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAudioPlayer } from 'expo-audio';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Assets from '../../assets/index';
import type { GameState, Word } from '../../types/VocabularyTypes';
import LevelUpModal from '../progress/LevelUpModal';
import SessionResultCard, {
  SessionResultActions,
  SessionResultStats,
  type SessionResultStat,
} from '../progress/SessionResultCard';
import { getXP } from '../progress/xpStorage';
import { useAccount } from '../account/AccountContext';
import { getXPLevel, getXPLevelStats } from '../progress/xpLevels';
import type { ThemeColors } from '../settings/ThemeContext';
import { freshFontFamily } from '../shared/freshDirection';
import { SOUND_EFFECT_OPTIONS, replaySoundEffect } from '../shared/soundEffects';
import Text from '../shared/ThemedText';
import { DesktopTypographyProvider } from '../shared/DesktopTypography';
import { getDesktopTypographyScale, getSheetDensity } from '../shared/responsiveLayout';
import useReducedMotion from '../shared/useReducedMotion';

export type SessionResultBanner = {
  kind: 'unlock' | 'record';
  emoji: string;
  label: string;
  message: string;
  kicker?: string;
};

interface CompletionModalProps {
  visible: boolean;
  gameState?: GameState;
  timerMode: boolean;
  wordsLength: number;
  isDarkMode: boolean;
  onReplay: (activateTimerMode?: boolean) => void;
  isFirstCompletion: boolean;
  timerModeUnlocked?: boolean;
  timerModeAvailable?: boolean;
  isPersonalBest: boolean;
  startedTimerMode: boolean;
  bestTimeForActiveCategory?: number | null;
  matchingSessionXp?: number;
  bonusXp?: number;
  // Claiming is what actually banks the session's XP. The screen supplies the
  // persistence call; nothing is written until the student presses Claim.
  onClaimXP?: () => Promise<unknown> | void;
  colors: ThemeColors;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  reviewWords?: Word[];
  onReviewWords?: () => void;
  // Leaves for the Account screen, or for the leaderboard when asked to.
  onGoToAccount?: (destination?: 'leaderboard') => void;
  title?: string;
  subtitle?: string;
  image?: any;
  isPerfect?: boolean;
  banner?: SessionResultBanner | null;
  statsItems?: Array<{ emoji: string; value: string | number; label: string }>;
  // The one stat shown as a pill on the XP card, e.g. "Matched 7 / 7" or "100% correct".
  // Falls back to the first of statsItems.
  mainStat?: string;
  sectionLabel?: string;
}

const normalizeXP = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0);

// The "120 / 200 XP, 80 to Level 3" line, counting up with the bar. It holds the per-frame
// progress as its own state, so each frame re-renders this one line of text — not the whole
// screen, which used to happen about a hundred times per claim, exactly while the XP was
// being banked. The number is derived from the animation value, so it is right even when the
// bar jumps straight to the end (reduced motion) or switches level.
function XpBarCaption({
  anim,
  fromXP,
  toXP,
  neededXP,
  nextLevel,
  staticText,
  style,
}: {
  anim: Animated.Value;
  fromXP: number;
  toXP: number;
  neededXP: number;
  nextLevel: number;
  staticText: string | null;
  style: React.ComponentProps<typeof Text>['style'];
}) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const listenerId = anim.addListener(({ value }) => {
      const next = Math.max(0, Math.min(1, value));
      setProgress((current) => (current === next ? current : next));
    });

    return () => anim.removeListener(listenerId);
  }, [anim]);

  const shown = Math.round(fromXP + (toXP - fromXP) * progress);

  return (
    <Text style={style}>
      {staticText ?? `${shown} / ${neededXP} XP, ${Math.max(0, neededXP - shown)} to Level ${nextLevel}`}
    </Text>
  );
}

export default function VocabularyCompletionModal({
  visible,
  timerMode,
  wordsLength,
  isDarkMode,
  onReplay,
  isFirstCompletion,
  timerModeUnlocked: timerModeUnlockedProp,
  timerModeAvailable: timerModeAvailableProp,
  isPersonalBest,
  colors,
  startedTimerMode,
  matchingSessionXp = 0,
  bonusXp = 0,
  onClaimXP,
  primaryActionLabel,
  onPrimaryAction,
  onSecondaryAction,
  onGoToAccount,
  title,
  subtitle,
  image,
  isPerfect,
  banner,
  statsItems,
  mainStat,
  sectionLabel = 'Vocabulary',
}: CompletionModalProps) {
  const bigSuccessPlayer = useAudioPlayer(Assets.bigsuccess, SOUND_EFFECT_OPTIONS);
  const bestSuccessPlayer = useAudioPlayer(Assets.bestsuccess, SOUND_EFFECT_OPTIONS);
  const claimPlayer = useAudioPlayer(Assets.success, SOUND_EFFECT_OPTIONS);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const animationsEnabled = !reducedMotion;
  const { session } = useAccount();
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();
  const desktopScale = getDesktopTypographyScale(viewportWidth, viewportHeight, 'fit');
  const { dense: denseLayout, veryShort: veryDenseLayout } = getSheetDensity(viewportWidth, viewportHeight, desktopScale);

  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const firstCardAnim = useRef(new Animated.Value(0)).current;
  const unlockCardAnim = useRef(new Animated.Value(0)).current;
  const xpCardAnim = useRef(new Animated.Value(0)).current;
  const actionAnim = useRef(new Animated.Value(0)).current;
  const barFillAnim = useRef(new Animated.Value(0)).current;
  // JS-thread twin of barFillAnim, run in lockstep: the bar itself moves on the native
  // driver, and only the counting number needs values on the JS side.
  const barCountAnim = useRef(new Animated.Value(0)).current;
  const revealTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const flowActiveRef = useRef(visible);
  const claimStartedRef = useRef(false);
  const hasPlayedOpenSoundRef = useRef(false);

  const [revealStage, setRevealStage] = useState(0);
  const [currentXP, setCurrentXP] = useState(0);
  const [xpReady, setXpReady] = useState(false);
  const [xpClaimed, setXpClaimed] = useState(false);
  const [claimingXP, setClaimingXP] = useState(false);
  const [showLevelUp, setShowLevelUp] = useState(false);
  const [flowFinished, setFlowFinished] = useState(false);
  const [displayedPersonalBest, setDisplayedPersonalBest] = useState(isPersonalBest);
  // The level bar first fills the level the student was on ('old'); after a level-up it
  // switches to the new level and fills with the XP carried over into it ('new').
  const [barPhase, setBarPhase] = useState<'old' | 'new'>('old');

  const timerModeUnlocked = timerModeUnlockedProp
    ?? (!timerMode && !startedTimerMode && isFirstCompletion);


  const timerModeAvailable = timerModeAvailableProp ?? timerModeUnlocked;
  const earnedThisSessionXP = normalizeXP(matchingSessionXp);
  // XP is banked on claim, so the stored total read on open is the pre-session one —
  // the post-session total is that plus what's about to be claimed.
  const previousXPBeforeSession = currentXP;
  const totalAfterSessionXP = currentXP + earnedThisSessionXP;
  const previousStats = React.useMemo(() => getXPLevelStats(previousXPBeforeSession), [previousXPBeforeSession]);
  const currentStats = React.useMemo(() => getXPLevelStats(totalAfterSessionXP), [totalAfterSessionXP]);
  const didLevelUpThisSession = earnedThisSessionXP > 0
    && getXPLevel(previousXPBeforeSession) < getXPLevel(totalAfterSessionXP);
  const inNewLevel = barPhase === 'new';
  const barFromPercent = inNewLevel ? 0 : previousStats.progressPercent;
  const barToPercent = inNewLevel
    ? currentStats.progressPercent
    : didLevelUpThisSession ? 100 : currentStats.progressPercent;
  const barFromXP = inNewLevel ? 0 : previousStats.progressXP;
  const barToXP = inNewLevel
    ? currentStats.progressXP
    : didLevelUpThisSession ? previousStats.neededXP : currentStats.progressXP;
  const barNeededXP = inNewLevel ? currentStats.neededXP : previousStats.neededXP;
  const displayedCurrentLevel = inNewLevel ? currentStats.level : previousStats.level;
  const displayedNextLevel = displayedCurrentLevel + 1;
  // Before claiming, the XP about to be added shows as a paler stretch of the bar.
  const waitingPercent = Math.min(
    100,
    ((previousStats.progressXP + earnedThisSessionXP) / Math.max(1, previousStats.neededXP)) * 100
  );

  const resultBanner: SessionResultBanner | null = banner !== undefined
    ? banner
    : (timerModeUnlocked
      ? {
          kind: 'unlock',
          emoji: '⏱️',
          label: 'Timer Mode',
          message: 'Race the clock on this lesson for bonus XP.',
        }
      : null);

  const unlockBanner = resultBanner?.kind === 'unlock' ? resultBanner : null;
  const recordBanner = resultBanner?.kind === 'record' ? resultBanner : null;
  const hasUnlockCard = !!unlockBanner;
  const xpRevealStage = hasUnlockCard ? 3 : 2;
  const actionRevealStage = hasUnlockCard ? 4 : 3;
  const continueButtonLabel = primaryActionLabel
    ?? (timerMode && displayedPersonalBest
      ? 'Beat your time!'
      : !timerMode && timerModeAvailable
        ? 'Try Timer Mode!'
        : 'Try Again');

  const defaultTitle = displayedPersonalBest ? 'New Best Time!' : 'Great job!';
  const defaultSubtitle = displayedPersonalBest
    ? 'Your fastest time yet.'
    : `You matched all ${wordsLength} pairs.`;
  // One headline and one plain sentence.
  const firstCardTitle = recordBanner?.label ?? title ?? defaultTitle;
  const firstCardSubtitle = recordBanner?.message ?? subtitle ?? defaultSubtitle;
  const firstCardTone = recordBanner
    ? (isPerfect ? 'perfect' : 'celebration')
    : isPerfect
      ? 'perfect'
      : 'success';

  // The results card leads with one main stat; other stats stay off this screen to keep it calm.
  const mainStatLabel = React.useMemo(() => {
    if (mainStat) return mainStat;
    const items = statsItems ?? [];
    // Timer Mode keeps the time to beat next to the time.
    const time = items.find((item) => item.label === 'Time');
    const best = items.find((item) => item.label === 'Best');
    if (time && best) return `Time ${time.value} · Best ${best.value}`;
    const first = items.find((item) => !/xp|bonus/i.test(item.label));
    return first ? `${first.label} ${first.value}` : '';
  }, [mainStat, statsItems]);
  const xpCardTitle = earnedThisSessionXP === 0
    ? 'No new XP this time'
    : xpClaimed || claimingXP
      ? `You've earned ${earnedThisSessionXP} XP`
      : `${earnedThisSessionXP} XP ready to claim`;
  // Null once the claim starts: the caption then counts along with the bar (XpBarCaption).
  const xpWaitingCaption = earnedThisSessionXP > 0 && !xpClaimed && !claimingXP
    ? `${barFromXP} / ${barNeededXP} XP, plus ${earnedThisSessionXP} waiting`
    : null;

  // The game's stats sit in the results card. The main stat is left out, and so are
  // XP figures (the card is about them already) and the perfect bonus (it has its own pill).
  const statTiles: SessionResultStat[] = React.useMemo(() => {
    const pill = mainStatLabel.toLowerCase();
    return (statsItems ?? [])
      .filter((item) => !/xp|bonus/i.test(item.label))
      .filter((item) => {
        if (!pill) return true;
        if (pill.includes(item.label.toLowerCase())) return false;
        const value = String(item.value).toLowerCase();
        return !(/[%/:]/.test(value) && pill.includes(value));
      })
      .slice(0, 3);
  }, [mainStatLabel, statsItems]);
  // The results card sits between the "Great job" card and the XP card. Tiles drop out on
  // short screens; the main stat stays.
  const showStatTiles = statTiles.length > 0 && !veryDenseLayout && !(hasUnlockCard && denseLayout);
  const hasStatsCard = !!mainStatLabel || showStatTiles;

  const clearRevealTimers = () => {
    revealTimersRef.current.forEach(clearTimeout);
    revealTimersRef.current = [];
  };

  const resetFlow = () => {
    flowActiveRef.current = false;
    clearRevealTimers();
    barFillAnim.stopAnimation();
    barCountAnim.stopAnimation();
    setRevealStage(0);
    setXpReady(false);
    setXpClaimed(false);
    setClaimingXP(false);
    setShowLevelUp(false);
    setFlowFinished(false);
    setBarPhase('old');
    claimStartedRef.current = false;
  };

  useEffect(() => {
    if (visible) {
      flowActiveRef.current = true;
    } else {
      resetFlow();
    }
    return () => {
      clearRevealTimers();
      barFillAnim.stopAnimation();
      barCountAnim.stopAnimation();
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (visible) setDisplayedPersonalBest(isPersonalBest);
  }, [isPersonalBest, visible]);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    getXP().then((xp) => {
      if (!active) return;
      setCurrentXP(xp);
      setXpReady(true);
    }).catch(() => {
      if (active) setXpReady(true);
    });
    return () => { active = false; };
  }, [matchingSessionXp, visible]);

  useEffect(() => {
    if (!visible || !xpReady) return;

    clearRevealTimers();
    setRevealStage(1);
    setXpClaimed(false);
    setClaimingXP(false);
    setBarPhase('old');
    backdropOpacity.setValue(animationsEnabled ? 0 : 1);
    firstCardAnim.setValue(animationsEnabled ? 0 : 1);
    unlockCardAnim.setValue(animationsEnabled ? 0 : 1);
    xpCardAnim.setValue(animationsEnabled ? 0 : 1);
    actionAnim.setValue(animationsEnabled ? 0 : 1);
    barFillAnim.setValue(0);
    barCountAnim.setValue(0);

    if (!animationsEnabled) {
      setRevealStage(actionRevealStage);
      return;
    }

    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 460,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.spring(firstCardAnim, {
        toValue: 1,
        friction: 10,
        tension: 60,
        delay: 100,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();

    if (hasUnlockCard) {
      revealTimersRef.current.push(setTimeout(() => {
        setRevealStage(2);
        Animated.spring(unlockCardAnim, {
          toValue: 1,
          friction: 10,
          tension: 60,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      }, 480));
    }

    revealTimersRef.current.push(setTimeout(() => {
      setRevealStage(xpRevealStage);
      Animated.spring(xpCardAnim, {
        toValue: 1,
        friction: 10,
        tension: 60,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    }, hasUnlockCard ? 940 : 520));

    revealTimersRef.current.push(setTimeout(() => {
      setRevealStage(actionRevealStage);
      Animated.spring(actionAnim, {
        toValue: 1,
        friction: 10,
        tension: 62,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    }, hasUnlockCard ? 1420 : 1020));

    return clearRevealTimers;
  }, [
    actionAnim,
    actionRevealStage,
    animationsEnabled,
    backdropOpacity,
    barFillAnim,
    barCountAnim,
    firstCardAnim,
    hasUnlockCard,
    unlockCardAnim,
    visible,
    xpCardAnim,
    xpRevealStage,
    xpReady,
  ]);

  useEffect(() => {
    if (!visible) {
      hasPlayedOpenSoundRef.current = false;
      return;
    }
    if (!xpReady || showLevelUp || hasPlayedOpenSoundRef.current) return;
    hasPlayedOpenSoundRef.current = true;
    replaySoundEffect((timerMode && displayedPersonalBest) || isPerfect ? bestSuccessPlayer : bigSuccessPlayer);
  }, [
    bestSuccessPlayer,
    bigSuccessPlayer,
    displayedPersonalBest,
    isPerfect,
    showLevelUp,
    timerMode,
    visible,
    xpReady,
  ]);

  const revealStyle = (animation: Animated.Value, distance = 12) => ({
    opacity: animation,
    transform: [
      {
        translateY: animation.interpolate({
          inputRange: [0, 1],
          outputRange: [distance, 0],
        }),
      },
      {
        scale: animation.interpolate({
          inputRange: [0, 1],
          outputRange: [0.97, 1],
        }),
      },
    ],
  });

  const defaultContinueAction = () => {
    if (onPrimaryAction) {
      onPrimaryAction();
      return;
    }
    onReplay(timerMode || timerModeAvailable);
  };

  const revealPostClaimAction = () => {
    setClaimingXP(false);
    setXpClaimed(true);
    if (!animationsEnabled) {
      actionAnim.setValue(1);
      return;
    }
    actionAnim.setValue(0);
    Animated.spring(actionAnim, {
      toValue: 1,
      friction: 10,
      tension: 62,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  // The result screen stays in place; a level-up opens as a popup on top of it.
  const finishXPClaim = () => {
    if (!flowActiveRef.current) return;
    revealPostClaimAction();
    if (didLevelUpThisSession) setShowLevelUp(true);
  };

  const handleClaimXP = () => {
    if (!flowActiveRef.current || claimStartedRef.current || claimingXP || xpClaimed) return;
    claimStartedRef.current = true;
    setClaimingXP(true);
    replaySoundEffect(claimPlayer);

    // This is the moment the session's XP is actually banked — the bar animation below
    // is just the visual for it, so kick off the write here rather than waiting on it.
    void Promise.resolve(onClaimXP?.()).catch(() => {});

    if (!animationsEnabled) {
      if (didLevelUpThisSession) setBarPhase('new');
      barFillAnim.setValue(1);
      barCountAnim.setValue(1);
      finishXPClaim();
      return;
    }

    // The bar scales on the native driver, so it stays smooth while the claim is busy on
    // the JS thread (banking XP, storage, network); its twin counts the number alongside.
    const fill = (duration: number) =>
      Animated.parallel([
        Animated.timing(barFillAnim, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(barCountAnim, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]);

    fill(earnedThisSessionXP > 0 ? (didLevelUpThisSession ? 1100 : 1650) : 600).start(({ finished }) => {
      if (!finished || !flowActiveRef.current) return;
      if (!didLevelUpThisSession) {
        finishXPClaim();
        return;
      }
      // Level reached: the bar moves to the new level and fills with the carried-over XP.
      setBarPhase('new');
      barFillAnim.setValue(0);
      barCountAnim.setValue(0);
      fill(650).start(({ finished: done }) => {
        if (done && flowActiveRef.current) finishXPClaim();
      });
    });
  };

  // Closing the level-up (or "Not now" on the reward) goes back to the result screen,
  // which shows the usual next-action button and the leaderboard link.
  const handleLevelUpDismiss = () => {
    setShowLevelUp(false);
  };

  const handlePostClaimAction = () => {
    if (!flowActiveRef.current) return;
    flowActiveRef.current = false;
    setFlowFinished(true);
    defaultContinueAction();
  };

  // Enter activates the same primary action the "Claim XP"/"Continue" button does —
  // without this, a browser's default Enter behavior on a still-focused exercise
  // input (e.g. Fill/Write's) could fire instead and exit the screen entirely. The
  // exercise's hidden input can still be focused underneath this overlay, so blur it
  // first — otherwise its own onSubmitEditing could react to the same keypress before
  // this listener gets a chance to.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') return undefined;
    if (!visible || showLevelUp || flowFinished) return undefined;

    (document.activeElement as HTMLElement | null)?.blur?.();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      // Mirror the button exactly: it only exists once the reveal reaches its stage,
      // and it's disabled mid-claim. Without these guards Enter could fire the action
      // while the card was still animating in, before the button was even on screen.
      if (revealStage < actionRevealStage || claimingXP) return;
      event.preventDefault();
      if (earnedThisSessionXP === 0 || xpClaimed) {
        handlePostClaimAction();
      } else {
        handleClaimXP();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, showLevelUp, flowFinished, revealStage, actionRevealStage, claimingXP, earnedThisSessionXP, xpClaimed]);

  const handleGoToAccountFromReward = () => {
    flowActiveRef.current = false;
    setFlowFinished(true);
    setShowLevelUp(false);
    // Let the nested native modal dismiss before navigation presents another screen.
    setTimeout(() => onGoToAccount?.(), 220);
  };

  const handleGoToLeaderboard = () => {
    flowActiveRef.current = false;
    setFlowFinished(true);
    setShowLevelUp(false);
    // Let the modal dismiss before navigation presents another screen.
    setTimeout(() => onGoToAccount?.('leaderboard'), 220);
  };

  // Back arrow / Android back. Leaving before claiming still saves the session's XP.
  const closeEndScreen = () => {
    if (!claimStartedRef.current && earnedThisSessionXP > 0) {
      claimStartedRef.current = true;
      void Promise.resolve(onClaimXP?.()).catch(() => {});
    }
    flowActiveRef.current = false;
    barFillAnim.stopAnimation();
    barCountAnim.stopAnimation();
    setFlowFinished(true);
    if (onSecondaryAction) {
      onSecondaryAction();
      return;
    }
    defaultContinueAction();
  };

  const topPad = denseLayout
    ? Platform.OS === 'web' ? 8 * desktopScale : Math.max(insets.top, 8)
    : Platform.OS === 'web' ? 18 * desktopScale : Math.max(insets.top, 20) + 8;
  const bottomPad = denseLayout
    ? Platform.OS === 'web' ? 8 * desktopScale : Math.max(insets.bottom, 6)
    : Platform.OS === 'web' ? 18 * desktopScale : Math.max(insets.bottom, 12) + 4;

  return (
    <DesktopTypographyProvider mode="fit">
      <>
      <Modal
        visible={visible && xpReady && !flowFinished}
        transparent
        animationType="none"
        statusBarTranslucent
        presentationStyle="overFullScreen"
        hardwareAccelerated
        onRequestClose={closeEndScreen}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.backdrop,
            {
              backgroundColor: isDarkMode ? 'rgba(7,15,28,0.54)' : 'rgba(20,20,25,0.55)',
              opacity: backdropOpacity,
            },
          ]}
        >
          {(
            <View style={[styles.viewport, { paddingTop: topPad, paddingBottom: bottomPad }]}>
            <View style={[styles.shell, { maxWidth: Math.round(570 * desktopScale) }]}>
              <SessionResultCard
                  colors={colors}
                  isDarkMode={isDarkMode}
                  tone={firstCardTone}
                  title={firstCardTitle}
                  subtitle={firstCardSubtitle}
                  image={recordBanner ? undefined : image}
                  heroEmoji={recordBanner?.emoji ?? (image ? undefined : isPerfect ? '\u{1F31F}' : '\u2728')}
                  heroVisualStyle={[
                    styles.completionHeroVisual,
                    denseLayout && styles.completionHeroVisualCompact,
                    desktopScale > 1 && {
                      width: Math.round((denseLayout ? 62 : 76) * desktopScale),
                      height: Math.round((denseLayout ? 62 : 76) * desktopScale),
                      borderRadius: Math.round((denseLayout ? 19 : 22) * desktopScale),
                    },
                    {
                      transform: [{
                        scale: firstCardAnim.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }),
                      }],
                    },
                  ]}
                  heroContainerStyle={[
                    styles.completionHero,
                    denseLayout && styles.completionHeroCompact,
                    veryDenseLayout && styles.completionHeroVeryCompact,
                    desktopScale > 1 && {
                      minHeight: Math.round((veryDenseLayout ? 108 : denseLayout ? 118 : 150) * desktopScale),
                      paddingVertical: Math.round((veryDenseLayout ? 14 : denseLayout ? 17 : 28) * desktopScale),
                    },
                    revealStyle(firstCardAnim, 10),
                  ]}
                  sectionLabel={sectionLabel}
                  onBack={onSecondaryAction ? closeEndScreen : undefined}
                  fitContent
                  bodyGap={12}
                  showHero={revealStage >= 1}
                  showBody={revealStage >= 2}
                  forceDense={denseLayout}
                >
                  {unlockBanner && revealStage >= 2 && (
                    <Animated.View
                      style={[
                        styles.unlockCard,
                        denseLayout && styles.unlockCardCompact,
                        desktopScale > 1 && {
                          minHeight: Math.round((denseLayout ? 82 : 94) * desktopScale),
                          gap: Math.round((denseLayout ? 12 : 15) * desktopScale),
                          borderRadius: Math.round(24 * desktopScale),
                          paddingVertical: Math.round((denseLayout ? 11 : 15) * desktopScale),
                          paddingHorizontal: Math.round((denseLayout ? 13 : 18) * desktopScale),
                        },
                        {
                          backgroundColor: isDarkMode ? '#392B0E' : '#FFF4CE',
                          borderColor: isDarkMode ? '#D49A24' : '#E2A51D',
                        },
                        revealStyle(unlockCardAnim, 14),
                      ]}
                    >
                      <View style={[
                        styles.unlockIcon,
                        desktopScale > 1 && {
                          width: Math.round(52 * desktopScale),
                          height: Math.round(52 * desktopScale),
                          borderRadius: Math.round(17 * desktopScale),
                        },
                        { backgroundColor: isDarkMode ? '#584016' : '#FFE38A' },
                      ]}>
                        <Text style={styles.unlockEmoji}>{unlockBanner.emoji}</Text>
                      </View>
                      <View style={styles.unlockCopy}>
                        <Text style={[styles.unlockKicker, { color: isDarkMode ? '#FFD46E' : '#A66500' }]}>New mode</Text>
                        <Text style={[styles.unlockTitle, denseLayout && styles.unlockTitleCompact, { color: isDarkMode ? '#FFE5A2' : '#704600' }]}>
                          {unlockBanner.label} Unlocked!
                        </Text>
                        <Text style={[styles.unlockMessage, { color: isDarkMode ? '#E5C77D' : '#87621B' }]}>
                          {unlockBanner.message}
                        </Text>
                      </View>
                    </Animated.View>
                  )}

                  {revealStage >= xpRevealStage && hasStatsCard && (
                    <Animated.View
                      style={[
                        styles.statsCard,
                        denseLayout && styles.statsCardCompact,
                        desktopScale > 1 && {
                          gap: Math.round((denseLayout ? 10 : 14) * desktopScale),
                          borderRadius: Math.round(24 * desktopScale),
                          padding: Math.round((denseLayout ? 14 : 18) * desktopScale),
                        },
                        {
                          backgroundColor: isDarkMode ? colors.surface : colors.card,
                          borderColor: colors.border,
                        },
                        revealStyle(xpCardAnim, 14),
                      ]}
                    >
                      <View style={styles.xpRewardCopy}>
                        <Text style={[styles.xpRewardKicker, { color: colors.secondaryText }]}>Your results</Text>
                        {!!mainStatLabel && (
                          <Text
                            style={[styles.statsCardTitle, denseLayout && styles.statsCardTitleCompact, { color: colors.text }]}
                            numberOfLines={2}
                          >
                            {mainStatLabel}
                          </Text>
                        )}
                      </View>
                      {showStatTiles && (
                        <SessionResultStats
                          colors={colors}
                          isDarkMode={isDarkMode}
                          items={statTiles}
                          reveal={revealStage >= xpRevealStage}
                          animationsEnabled={animationsEnabled}
                          revealDelay={80}
                          forceDense={denseLayout}
                        />
                      )}
                    </Animated.View>
                  )}

                  {revealStage >= xpRevealStage && (
                    <View style={styles.xpRewardWrap}>
                      {bonusXp > 0 && (
                        <Animated.View
                          style={[
                            styles.perfectBonusPill,
                            { backgroundColor: '#D63B55', borderColor: isDarkMode ? '#3A1218' : '#FFE0E5' },
                            revealStyle(xpCardAnim, 8),
                          ]}
                        >
                          <Text style={styles.perfectBonusPillText}>Perfect! Bonus ×1.5</Text>
                        </Animated.View>
                      )}
                      <Animated.View
                        style={[
                          styles.xpRewardCard,
                          denseLayout && styles.xpRewardCardCompact,
                          desktopScale > 1 && {
                            gap: Math.round((denseLayout ? 12 : 16) * desktopScale),
                            borderRadius: Math.round(24 * desktopScale),
                            padding: Math.round((denseLayout ? 14 : 18) * desktopScale),
                          },
                          {
                            backgroundColor: isDarkMode ? colors.surface : colors.card,
                            borderColor: colors.border,
                          },
                          revealStyle(xpCardAnim, 14),
                        ]}
                      >
                        <View style={styles.xpRewardHeading}>
                          <View style={[
                            styles.xpRewardIcon,
                            desktopScale > 1 && {
                              width: Math.round(48 * desktopScale),
                              height: Math.round(48 * desktopScale),
                              borderRadius: Math.round(16 * desktopScale),
                            },
                            { backgroundColor: colors.primarySoft },
                          ]}>
                            <Text style={styles.xpRewardEmoji}>✨</Text>
                          </View>
                          <View style={styles.xpRewardCopy}>
                            <Text style={[styles.xpRewardKicker, { color: colors.secondaryText }]}>XP reward</Text>
                            <Text
                              style={[
                                styles.xpRewardTitle,
                                denseLayout && styles.xpRewardTitleCompact,
                                { color: colors.text },
                              ]}
                            >
                              {xpCardTitle}
                            </Text>
                          </View>
                        </View>

                      {didLevelUpThisSession && inNewLevel && (
                        <View style={[styles.levelReachedPill, { backgroundColor: isDarkMode ? '#218D55' : '#1A9A5B' }]}>
                          <Text style={styles.levelReachedPillText}>Level {currentStats.level} reached!</Text>
                        </View>
                      )}
                      <View style={styles.xpProgressRow}>
                        <View style={[
                          styles.levelCircle,
                          desktopScale > 1 && {
                            width: Math.round(36 * desktopScale),
                            height: Math.round(36 * desktopScale),
                            borderRadius: Math.round(18 * desktopScale),
                          },
                          { backgroundColor: colors.primary },
                        ]}>
                          <Text style={[styles.levelCircleText, { color: colors.buttonText }]}>{displayedCurrentLevel}</Text>
                        </View>
                        <View style={styles.xpBarCenter}>
                          <View style={[
                            styles.xpBarTrack,
                            desktopScale > 1 && { height: Math.round(13 * desktopScale) },
                            { backgroundColor: colors.progressTrack },
                          ]}>
                            {earnedThisSessionXP > 0 && !xpClaimed && !claimingXP && (
                              <View
                                style={[
                                  styles.xpBarFill,
                                  { width: `${waitingPercent}%`, backgroundColor: colors.primary, opacity: 0.3 },
                                ]}
                              />
                            )}
                            <Animated.View
                              style={[
                                styles.xpBarFill,
                                {
                                  // Width can't animate on the native driver: the fill is laid
                                  // out at its final width and scaled up from the start width.
                                  width: `${barToPercent}%`,
                                  transformOrigin: 'left',
                                  transform: [{
                                    scaleX: barFillAnim.interpolate({
                                      inputRange: [0, 1],
                                      outputRange: [barToPercent > 0 ? barFromPercent / barToPercent : 1, 1],
                                    }),
                                  }],
                                  backgroundColor: colors.primary,
                                },
                              ]}
                            />
                          </View>
                          <XpBarCaption
                            anim={barCountAnim}
                            fromXP={barFromXP}
                            toXP={barToXP}
                            neededXP={barNeededXP}
                            nextLevel={displayedNextLevel}
                            staticText={xpWaitingCaption}
                            style={[styles.xpBarLabel, { color: colors.secondaryText }]}
                          />
                        </View>
                        <View style={[
                          styles.levelCircle,
                          styles.nextLevelCircle,
                          desktopScale > 1 && {
                            width: Math.round(36 * desktopScale),
                            height: Math.round(36 * desktopScale),
                            borderRadius: Math.round(18 * desktopScale),
                          },
                          { backgroundColor: colors.progressTrack },
                        ]}>
                          <Text style={[styles.levelCircleText, { color: colors.secondaryText }]}>{displayedNextLevel}</Text>
                        </View>
                      </View>
                      </Animated.View>
                    </View>
                  )}

                  {revealStage >= actionRevealStage && (
                    <Animated.View style={[styles.actionBlock, revealStyle(actionAnim, 10)]}>
                      <SessionResultActions
                        colors={colors}
                        isDarkMode={isDarkMode}
                        primaryLabel={earnedThisSessionXP === 0
                          ? 'Try Again'
                          : xpClaimed
                            ? continueButtonLabel
                            : claimingXP
                              ? 'Claiming XP…'
                              : `Claim ${earnedThisSessionXP} XP`}
                        onPrimary={earnedThisSessionXP === 0 || xpClaimed ? handlePostClaimAction : handleClaimXP}
                        primaryDisabled={claimingXP}
                        // Only once the XP is banked, so the board already counts this session.
                        onLeaderboard={session && onGoToAccount && (xpClaimed || earnedThisSessionXP === 0) ? handleGoToLeaderboard : undefined}
                        forceDense={denseLayout}
                      />
                      {earnedThisSessionXP > 0 && !xpClaimed && (
                        <Text style={[styles.claimHint, { color: colors.secondaryText }]}>
                          Your XP is saved when you claim it.
                        </Text>
                      )}
                    </Animated.View>
                  )}
              </SessionResultCard>
            </View>
            </View>
          )}
        </Animated.View>
      </Modal>

      <LevelUpModal
        visible={visible && showLevelUp && !flowFinished}
        totalXP={totalAfterSessionXP}
        sessionXP={earnedThisSessionXP}
        colors={colors}
        isDarkMode={isDarkMode}
        onDismiss={handleLevelUpDismiss}
        onGoToAccount={onGoToAccount ? handleGoToAccountFromReward : undefined}
        hasBackdropUnderlay
      />
      </>
    </DesktopTypographyProvider>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    // No zIndex/elevation needed: this View lives inside RN's own <Modal>, which already
    // renders in its own top-level native window/Android Activity above everything else.
    // The old elevation:99999 here was pure leftover and, since this backdrop's own
    // background is intentionally translucent (and animates through opacity), Android
    // rendered that huge elevation as an opaque white plate with a thick grey shadow ring
    // instead of the intended see-through scrim.
  },
  viewport: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  shell: {
    minHeight: 0,
    width: '100%',
    maxWidth: 570,
    alignSelf: 'center',
    position: 'relative',
  },
  completionHero: {
    minHeight: 150,
    paddingVertical: 28,
  },
  completionHeroCompact: {
    minHeight: 118,
    paddingVertical: 17,
  },
  completionHeroVeryCompact: {
    minHeight: 108,
    paddingVertical: 14,
  },
  completionHeroVisual: {
    width: 76,
    height: 76,
    borderRadius: 22,
  },
  completionHeroVisualCompact: {
    width: 62,
    height: 62,
    borderRadius: 19,
  },
  unlockCard: {
    width: '100%',
    minHeight: 94,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    borderRadius: 24,
    borderWidth: 3,
    paddingVertical: 16,
    paddingHorizontal: 18,
    // boxShadow only — a native elevation shadow composites separately from this card's
    // reveal fade, showing through the half-transparent card as a grey plate with a hard edge.
    boxShadow: '0px 6px 16px rgba(151,105,15,0.16)',
  },
  unlockCardCompact: {
    minHeight: 82,
    gap: 12,
    borderRadius: 24,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  unlockIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  unlockEmoji: {
    fontSize: 27,
    lineHeight: 32,
  },
  unlockCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  unlockKicker: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: freshFontFamily.extrabold,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  unlockTitle: {
    fontSize: 21,
    lineHeight: 25,
    fontWeight: freshFontFamily.extrabold,
    letterSpacing: -0.2,
  },
  unlockTitleCompact: {
    fontSize: 18,
    lineHeight: 22,
  },
  unlockMessage: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: freshFontFamily.medium,
  },
  xpRewardCard: {
    width: '100%',
    gap: 16,
    borderRadius: 24,
    borderWidth: 3,
    padding: 18,
    boxShadow: '0px 7px 20px rgba(40,60,110,0.10)',
  },
  xpRewardCardCompact: {
    gap: 12,
    borderRadius: 24,
    padding: 14,
  },
  statsCard: {
    width: '100%',
    gap: 14,
    borderRadius: 24,
    borderWidth: 3,
    padding: 18,
    boxShadow: '0px 7px 20px rgba(40,60,110,0.10)',
  },
  statsCardCompact: {
    gap: 10,
    padding: 14,
  },
  statsCardTitle: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: freshFontFamily.extrabold,
    letterSpacing: -0.2,
  },
  statsCardTitleCompact: {
    fontSize: 18,
    lineHeight: 23,
  },
  levelReachedPill: {
    alignSelf: 'center',
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 14,
    marginBottom: -6,
  },
  levelReachedPillText: {
    color: '#FFFFFF',
    fontSize: 13,
    lineHeight: 17,
    fontWeight: freshFontFamily.extrabold,
  },
  claimHint: {
    marginTop: 8,
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: freshFontFamily.medium,
    textAlign: 'center',
  },
  xpRewardHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  xpRewardIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  xpRewardEmoji: {
    fontSize: 25,
    lineHeight: 30,
  },
  xpRewardCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  xpRewardKicker: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: freshFontFamily.extrabold,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  xpRewardTitle: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: freshFontFamily.extrabold,
    letterSpacing: -0.2,
  },
  xpRewardTitleCompact: {
    fontSize: 19,
    lineHeight: 24,
  },
  xpRewardWrap: {
    width: '100%',
    alignItems: 'center',
  },
  perfectBonusPill: {
    borderRadius: 999,
    borderWidth: 2,
    paddingVertical: 6,
    paddingHorizontal: 16,
    marginBottom: -12,
    zIndex: 1,
    boxShadow: '0px 2px 6px rgba(0,0,0,0.18)',
  },
  perfectBonusPillText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: freshFontFamily.extrabold,
    letterSpacing: 0.2,
  },
  xpProgressRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  levelCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  nextLevelCircle: {
    opacity: 0.82,
  },
  levelCircleText: {
    width: '100%',
    fontSize: 14,
    lineHeight: 36,
    fontWeight: freshFontFamily.extrabold,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  xpBarCenter: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  xpBarTrack: {
    width: '100%',
    height: 13,
    borderRadius: 999,
    overflow: 'hidden',
    position: 'relative',
  },
  // Absolute so the paler "waiting" stretch and the fill sit on top of each other.
  xpBarFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 999,
  },
  xpBarLabel: {
    marginTop: 5,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: freshFontFamily.bold,
    textAlign: 'center',
  },
  actionBlock: {
    width: '100%',
    marginTop: 0,
  },
});
