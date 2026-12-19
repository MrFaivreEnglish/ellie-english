// A battle: everyone plays the same game (Matching boards, Writing words or Grammar questions) and is ranked on
// time plus 5 seconds for each mistake. Opened from a vocabulary lesson ("Battle", to start one and share its
// code) or from Challenges (to join with a code, or to pick a game and a topic and start one). Without an account, a player joins as a guest
// under a drawn name and avatar (GUEST_BATTLES_OPEN); starting a battle needs an account.
// Every game opens in a waiting room: the host shows the code, players join and see the others arrive, and
// the host's Start gives everyone the same 3, 2, 1 (server time). The host plays too or only runs the board.
// Steps: ready (the host's waiting room) or join (type the code) -> lobby (a player waiting) -> play ->
// results, which refresh while the battle runs. See battleLogic.ts and the battle migrations.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useIsFocused, useNavigation, usePreventRemove, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import type { RootStackParamList } from '../../types/navigationTypes';
import type { Word } from '../../types/VocabularyTypes';
import Text from '../shared/ThemedText';
import BackButton from '../shared/BackButton';
import { getTopSafeAreaInset } from '../shared/responsiveLayout';
import { triggerSelectionHaptic } from '../shared/haptics';
import { useTheme } from '../settings/ThemeContext';
import { useAccount } from '../account/AccountContext';
import VocabularyMatching from '../vocabulary/VocabularyMatching';
import { useVocabularyGame } from '../vocabulary/useVocabularyGame';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { GUEST_BATTLES_OPEN } from '../play/challengesAccess';
import { bilingual } from '../shared/bilingual';
import {
  BattleRequestError,
  cancelBattle,
  createBattle,
  fetchBattleLobby,
  fetchBattleResults,
  finishBattle,
  joinBattle,
  leaveBattle,
  setBattleTournament,
  startBattle,
  type BattleAs,
} from './battleApi';
import BattleResultsView from './BattleResultsView';
import BattleWritingGame from './BattleWritingGame';
import BattleGrammarGame from './BattleGrammarGame';
import {
  BATTLE_COLORS,
  BATTLE_GAME_LOOK,
  BattleBanner,
  BattleGameHeader,
  ChunkyButton,
  CodeEntryCard,
  CodeTiles,
  CountdownPill,
  GuestNameCard,
  InfoPill,
  LobbyPlayers,
  OverallStandings,
  StartBattleChoices,
  StartCountdown,
  useBattleInk,
} from './BattleParts';
import {
  BATTLE_BOARD_REFRESH_MS,
  BATTLE_GAME_INFO,
  BATTLE_LOBBY_REFRESH_MS,
  BATTLE_NEXT_REFRESH_MS,
  BATTLE_PAIRS_PER_SET,
  battleRefreshDelayMs,
  battleResultsSignature,
  battleErrorMessage,
  battleStillRunning,
  battleWaitingForNext,
  cleanBattleCode,
  isCompleteBattleCode,
  startedBattleGame,
  tournamentIsOver,
  type BattleGame,
  type BattleGameKind,
  type BattleLobby,
  type BattleResults,
  type BattleTopic,
} from './battleLogic';
import { randomGuestIdentity, type GuestIdentity } from './guestIdentity';

type Step =
  | { kind: 'enterCode' }
  | { kind: 'busy'; label: string }
  | { kind: 'ready'; code: string; roomCode: string; round: number; closesAt: number; clockOffsetMs: number }
  | { kind: 'lobby'; game: BattleGame }
  | { kind: 'playing'; game: BattleGame }
  | { kind: 'results'; code: string }
  | { kind: 'error'; message: string; retry?: () => void };

type FinishedResult = { code: string; timeMs: number; mistakes: number };

// After a game the screens come one at a time, as on a quiz show: the player's own place, then the board.
type ResultsView = 'me' | 'game' | 'overall';
// How long a player's own result stays before the board slides in.
const OWN_RESULT_MS = 5500;

// A result that does not reach the server is sent again: 3 tries, 1.5 s then 3 s apart.
const FINISH_TRIES = 3;
const FINISH_RETRY_MS = 1500;
// A guest whose drawn name is taken in this battle draws again, this many times.
const NAME_TRIES = 3;
// Players between games check for the next one every 8 s for about 3 minutes, then more slowly.
const NEXT_FAST_REFRESHES = 20;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
// The server's reason for refusing, or null when it was not reached.
const reasonOf = (error: unknown) => (error instanceof BattleRequestError ? error.reason : null);
const messageOf = (error: unknown) => (error as Error)?.message || battleErrorMessage(error);

const serverNow = (clockOffsetMs: number) => Date.now() + clockOffsetMs;

// The countdown first when the game has not begun yet, then the game.
function BattleStartGate({ game, children }: { game: BattleGame; children: React.ReactNode }) {
  const [go, setGo] = useState(() => !game.startedAt || game.startedAt <= serverNow(game.clockOffsetMs));
  if (!go && game.startedAt) {
    return (
      <StartCountdown
        startsAt={game.startedAt}
        clockOffsetMs={game.clockOffsetMs}
        onDone={() => setGo(true)}
        game={game.game}
        topic={game.lessonTitle}
        round={game.round}
      />
    );
  }
  return <>{children}</>;
}

function BattleMatchingGame({ game, onFinished }: { game: BattleGame; onFinished: (timeMs: number, mistakes: number) => void }) {
  const { colors, isDarkMode } = useTheme();
  const { height } = useWindowDimensions();
  const words = useMemo<Word[]>(() => game.words.map((word) => ({ english: word.english, french: word.french })), [game.words]);
  // Battles give no XP: the pairs' pending XP is never committed, and the board hides the XP figure.
  const {
    gameState,
    matchingGamePairs,
    initializeGameSet,
    handleCardPress,
    matchingMistakeCount,
  } = useVocabularyGame(words, true, true, `battle-${game.code}`, false, false, game.pairsPerSet, game.seed);
  const reportedRef = useRef(false);

  useEffect(() => {
    initializeGameSet();
    // Once, for this battle's words.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!gameState.hasCompletedOnce || reportedRef.current) return;
    reportedRef.current = true;
    onFinished(gameState.timer, matchingMistakeCount);
  }, [gameState.hasCompletedOnce, gameState.timer, matchingMistakeCount, onFinished]);

  return (
    <View style={styles.gameWrap}>
      <BattleGameHeader
        title={game.lessonTitle}
        mistakes={matchingMistakeCount}
        finishBy={game.finishBy}
        clockOffsetMs={game.clockOffsetMs}
        code={game.roomCode}
      />
      <VocabularyMatching
        gameState={gameState}
        matchingGamePairs={matchingGamePairs}
        onCardPress={handleCardPress}
        colors={colors}
        isDarkMode={isDarkMode}
        words={words}
        timerMode
        showXp={false}
        availableHeight={Math.max(320, height - 250)}
        pairsPerSet={game.pairsPerSet}
      />
    </View>
  );
}

// The code sits on its own line so one tap selects it.
export const battleShareMessage = (code: string, game?: BattleGameKind, topic?: string) => {
  const what = [game ? BATTLE_GAME_INFO[game].name : '', topic?.trim() ?? ''].filter(Boolean).join(' - ');
  const title = what ? `Join my Ellie battle: ${what}.` : 'Join my Ellie battle.';
  return `${title}\nCode:\n${code}\nCopy the code, then in Ellie: Challenges > Paste the code.`;
};

// The web can share only where the browser offers it; phones always can.
const canShareCode = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && typeof navigator.share === 'function');

export default function BattleScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Battle'>>();
  const params = route.params;
  const insets = useSafeAreaInsets();
  const { colors, isAndroidStatusBarEnabled, isDarkMode } = useTheme();
  const { ink, soft } = useBattleInk();
  const { session, isConfigured } = useAccount();
  const topInset = getTopSafeAreaInset(Platform.OS, insets.top, isAndroidStatusBarEnabled);
  const isGuest = !session;
  const battleAs = useMemo<BattleAs>(() => ({ guest: isGuest }), [isGuest]);

  const [step, setStep] = useState<Step>(() =>
    params?.start ? { kind: 'busy', label: 'Starting the battle...' } : { kind: 'enterCode' }
  );
  const [typedCode, setTypedCode] = useState(cleanBattleCode(params?.code ?? ''));
  const [guestIdentity, setGuestIdentity] = useState<GuestIdentity>(() => randomGuestIdentity());
  const [results, setResults] = useState<BattleResults | null>(null);
  const [lobby, setLobby] = useState<BattleLobby | null>(null);
  const [resultsError, setResultsError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [unsentResult, setUnsentResult] = useState<FinishedResult | null>(null);
  const startedRef = useRef<BattleTopic | null>(null);
  const [series, setSeries] = useState<BattleTopic[]>([]);
  const [tournament, setTournament] = useState<{ title: string; races: number } | null>(null);
  const resultsRef = useRef(results);
  resultsRef.current = results;
  const resultsSignatureRef = useRef('');
  const [chosenView, setChosenView] = useState<{ code: string; view: ResultsView } | null>(null);
  const [otherGamesOpen, setOtherGamesOpen] = useState(false);
  const { width, height } = useWindowDimensions();
  const sideways = width >= 900 && width > height;

  const start = useCallback(async (topic: BattleTopic, cup?: { title: string; races: number } | null) => {
    triggerSelectionHaptic();
    setStep({ kind: 'busy', label: topic.room ? 'Starting the next game...' : 'Starting the battle...' });
    setResultsError(null);
    setSendError(null);
    setUnsentResult(null);
    setOtherGamesOpen(false);
    try {
      const code = await createBattle(topic, BATTLE_PAIRS_PER_SET);
      const naming = cup && !topic.room ? cup : null;
      const [fetched] = await Promise.all([
        fetchBattleResults(code),
        naming ? setBattleTournament(code, naming.title, naming.races) : null,
      ]);
      const first = naming && !fetched.tournament ? { ...fetched, tournament: { title: naming.title, games: naming.races } } : fetched;
      setResults(first);
      setLobby(null);
      setStep({
        kind: 'ready',
        code,
        roomCode: first.roomCode || code,
        round: first.round,
        closesAt: first.closesAt,
        clockOffsetMs: first.clockOffsetMs,
      });
    } catch (error) {
      setStep({ kind: 'error', message: messageOf(error), retry: () => void start(topic, cup) });
    }
  }, []);

  useEffect(() => {
    if (!session || !params?.start || startedRef.current === params.start) return;
    startedRef.current = params.start;
    setSeries(params.series ?? []);
    setTournament(params.cup ?? null);
    void start(params.start, params.cup);
  }, [params?.cup, params?.series, params?.start, session, start]);

  const playNextInSeries = useCallback((roomCode: string) => {
    const [next, ...rest] = series;
    if (!next) return;
    setSeries(rest);
    void start({ ...next, room: roomCode });
  }, [series, start]);

  const openThemePicker = useCallback((room?: string) => {
    triggerSelectionHaptic();
    if (room) navigation.navigate('BattleThemePicker', { room });
    else navigation.navigate('BattleThemePicker');
  }, [navigation]);

  const openTopicPicker = useCallback((game: BattleGameKind, room?: string) => {
    triggerSelectionHaptic();
    if (game === 'grammar') {
      if (room) navigation.navigate('BattleGrammarPicker', { room });
      else navigation.navigate('BattleGrammarPicker');
    } else navigation.navigate('BattleTopicPicker', room ? { pickForBattle: true, game, room } : { pickForBattle: true, game });
  }, [navigation]);

  const join = useCallback(async (code: string) => {
    triggerSelectionHaptic();
    setStep({ kind: 'busy', label: 'Joining...' });
    if (resultsRef.current && resultsRef.current.code !== code) {
      setResults(null);
      setResultsError(null);
      setSendError(null);
      setUnsentResult(null);
      resultsSignatureRef.current = '';
    }
    let identity = guestIdentity;
    for (let attempt = 1; ; attempt += 1) {
      try {
        const game = await joinBattle(code, { ...battleAs, guestAs: identity });
        // Back in a battle joined before: the guest keeps the name they had.
        if (game.guestName) {
          setGuestIdentity({
            name: game.guestName,
            avatarId: game.guestAvatarId ?? identity.avatarId,
            colorId: game.guestColorId ?? identity.colorId,
          });
        }
        setLobby(null);
        setStep({ kind: game.startedAt == null ? 'lobby' : 'playing', game });
        return;
      } catch (error) {
        if (reasonOf(error) === 'battle_name_taken' && attempt < NAME_TRIES) {
          identity = randomGuestIdentity(identity);
          setGuestIdentity(identity);
          continue;
        }
        // The code again after playing its latest game: back to those results, to wait there for the next one.
        if (reasonOf(error) === 'battle_already_played') {
          try {
            const played = await fetchBattleResults(code, battleAs);
            resultsSignatureRef.current = '';
            setResults(played);
            setStep({ kind: 'results', code: played.code });
            return;
          } catch {}
        }
        // Joining again is safe (the server gives the same game back), so a lost connection can be retried.
        const unreached = reasonOf(error) == null;
        setStep({ kind: 'error', message: messageOf(error), retry: unreached ? () => void join(code) : undefined });
        return;
      }
    }
  }, [battleAs, guestIdentity]);

  // The host's Start. Playing too joins first, so the host gets the same countdown as everyone; only hosting
  // goes straight to the board, which follows the players live.
  const startGame = useCallback(async (code: string, play: boolean) => {
    triggerSelectionHaptic();
    setStep({ kind: 'busy', label: 'Starting...' });
    try {
      const game = play ? await joinBattle(code, battleAs) : null;
      const started = await startBattle(code);
      setLobby(null);
      if (game && started.startedAt) {
        setStep({ kind: 'playing', game: startedBattleGame({ ...game, clockOffsetMs: started.clockOffsetMs }, started.startedAt) });
        return;
      }
      resultsSignatureRef.current = '';
      setStep({ kind: 'results', code });
      void fetchBattleResults(code, battleAs).then(setResults).catch(() => {});
    } catch (error) {
      setStep({ kind: 'error', message: messageOf(error), retry: () => void startGame(code, play) });
    }
  }, [battleAs]);

  // From the code box on Challenges: a signed-in player joins at once (a guest first sees their drawn name).
  const autoJoinedRef = useRef<string | null>(null);
  useEffect(() => {
    const code = cleanBattleCode(params?.code ?? '');
    if (!params?.join || !session || !isCompleteBattleCode(code) || autoJoinedRef.current === code) return;
    autoJoinedRef.current = code;
    void join(code);
  }, [join, params?.code, params?.join, session]);

  // Refreshes that brought nothing new in a row: each one waits a little longer (battleRefreshDelayMs).
  const unchangedRefreshesRef = useRef(0);

  const loadResults = useCallback(async (code: string) => {
    try {
      const fresh = await fetchBattleResults(code, battleAs);
      const signature = battleResultsSignature(fresh);
      unchangedRefreshesRef.current = signature === resultsSignatureRef.current ? unchangedRefreshesRef.current + 1 : 0;
      resultsSignatureRef.current = signature;
      setResults(fresh);
      setResultsError(null);
    } catch (error) {
      setResultsError(messageOf(error));
    }
  }, [battleAs]);

  // Sends the result, trying again when the server could not be reached; the server takes it until the
  // player's 5 minutes are up. If every try fails, the result is kept for the "Send my result again" button.
  const sendResult = useCallback(async (result: FinishedResult) => {
    setSendError(null);
    setUnsentResult(null);
    for (let attempt = 1; ; attempt += 1) {
      try {
        await finishBattle(result.code, result.timeMs, result.mistakes, battleAs);
        break;
      } catch (error) {
        const reason = reasonOf(error);
        // An earlier try got there, only its answer was lost.
        if (reason === 'battle_already_played') break;
        if (reason != null || attempt >= FINISH_TRIES) {
          setSendError(messageOf(error));
          if (reason == null) setUnsentResult(result);
          break;
        }
        await wait(FINISH_RETRY_MS * attempt);
      }
    }
    await loadResults(result.code);
  }, [battleAs, loadResults]);

  const handleFinished = useCallback((code: string, timeMs: number, mistakes: number) => {
    setStep({ kind: 'results', code });
    void sendResult({ code, timeMs, mistakes });
  }, [sendResult]);

  // Out of time mid-game: straight to the results, as the server would refuse the score now.
  const playingGame = step.kind === 'playing' ? step.game : null;
  useEffect(() => {
    if (!playingGame?.finishBy) return undefined;
    const msLeft = playingGame.finishBy - serverNow(playingGame.clockOffsetMs);
    const timer = setTimeout(() => {
      setStep({ kind: 'results', code: playingGame.code });
      setSendError(bilingual("Time's up! Your result was not counted.", 'Temps écoulé ! Ton résultat ne compte pas.'));
      void loadResults(playingGame.code);
    }, Math.max(0, msLeft) + 500);
    return () => clearTimeout(timer);
  }, [loadResults, playingGame]);

  const playAnother = useCallback(() => {
    triggerSelectionHaptic();
    setResults(null);
    setResultsError(null);
    setSendError(null);
    setUnsentResult(null);
    setTypedCode('');
    setStep({ kind: 'enterCode' });
  }, []);

  // Leaving mid-game ends the try: no score, and the code cannot start it again. Ask first. The server is told
  // without waiting for it (a lost request only means the player is shown as playing until their time runs out).
  // A player between games waits in the room too: leaving means typing the code again, so ask first.
  const waitingInRoom = step.kind === 'results' && !!results && !results.isCreator && (!!results.next || battleWaitingForNext(results));
  usePreventRemove(step.kind === 'playing' || waitingInRoom, ({ data }) => {
    if (step.kind !== 'playing') {
      confirmDestructive(
        results?.tournament ? 'Leave the tournament?' : 'Leave the battle?',
        'The next game starts here by itself. If you leave, you will need the code to come back.',
        () => navigation.dispatch(data.action)
      );
      return;
    }
    const code = step.kind === 'playing' ? step.game.code : null;
    confirmDestructive(
      'Leave the battle?',
      'You will not get a score, and you cannot play this battle again.',
      () => {
        if (code) void leaveBattle(code, battleAs).catch(() => {});
        navigation.dispatch(data.action);
      }
    );
  });

  // Results refresh while someone could still finish, on the start screen and after playing, but only while
  // this screen is shown and the app is open, and more slowly while nothing changes (few Supabase requests).
  const isFocused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  const worthRefreshing = (latest: BattleResults) => battleStillRunning(latest) || battleWaitingForNext(latest);
  const watchedCode = step.kind === 'results' ? step.code : null;
  const keepRefreshing = watchedCode != null && (results == null || worthRefreshing(results));
  useEffect(() => {
    if (!watchedCode || !keepRefreshing || !isFocused || !appActive) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    // Back on the screen: catch up at the normal pace.
    unchangedRefreshesRef.current = 0;
    // The host's board follows a running game closely; players between games look for the next one often
    // enough to reach its waiting room in time.
    const delay = () => {
      const latest = resultsRef.current;
      if (latest?.isCreator && battleStillRunning(latest)) return BATTLE_BOARD_REFRESH_MS;
      if (latest && !battleStillRunning(latest) && battleWaitingForNext(latest) && unchangedRefreshesRef.current < NEXT_FAST_REFRESHES) {
        return BATTLE_NEXT_REFRESH_MS;
      }
      return battleRefreshDelayMs(unchangedRefreshesRef.current);
    };
    const schedule = () => {
      timer = setTimeout(async () => {
        const latest = resultsRef.current;
        if (stopped || (latest && !worthRefreshing(latest))) return;
        await loadResults(watchedCode);
        if (!stopped) schedule();
      }, delay());
    };
    schedule();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [appActive, isFocused, keepRefreshing, loadResults, watchedCode]);

  // The waiting room refreshes every 3 seconds: the host sees who has joined, players see the Start.
  const lobbyCode = step.kind === 'ready' ? step.code : step.kind === 'lobby' ? step.game.code : null;
  const stepRef = useRef(step);
  stepRef.current = step;
  useEffect(() => {
    if (!lobbyCode || !isFocused || !appActive) return undefined;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const check = async () => {
      try {
        const fresh = await fetchBattleLobby(lobbyCode, battleAs);
        if (stopped) return;
        setLobby(fresh);
        const current = stepRef.current;
        if (current.kind === 'lobby' && fresh.startedAt) {
          setStep({ kind: 'playing', game: startedBattleGame({ ...current.game, clockOffsetMs: fresh.clockOffsetMs }, fresh.startedAt) });
          return;
        }
        if (current.kind === 'lobby' && serverNow(fresh.clockOffsetMs) > fresh.closesAt) {
          setStep({ kind: 'error', message: 'The host did not start this battle in time.' });
          return;
        }
      } catch (error) {
        if (stopped) return;
        if (stepRef.current.kind === 'lobby' && reasonOf(error) != null) {
          const closed = reasonOf(error) === 'battle_not_found';
          setStep({ kind: 'error', message: closed ? 'The host closed this battle.' : messageOf(error) });
          return;
        }
      }
      if (!stopped) timer = setTimeout(() => void check(), BATTLE_LOBBY_REFRESH_MS);
    };
    void check();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [appActive, battleAs, isFocused, lobbyCode]);

  // Leaving the waiting room is free: the player is only taken off the list.
  const waitingCode = step.kind === 'lobby' ? step.game.code : null;
  useEffect(() => {
    if (!waitingCode) return undefined;
    return navigation.addListener('beforeRemove', () => {
      void leaveBattle(waitingCode, battleAs).catch(() => {});
    });
  }, [battleAs, navigation, waitingCode]);

  // The host leaving their waiting room closes the battle, so nobody waits for a Start that will not come.
  const hostingCode = step.kind === 'ready' ? step.code : null;
  useEffect(() => {
    if (!hostingCode) return undefined;
    return navigation.addListener('beforeRemove', () => {
      void cancelBattle(hostingCode).catch(() => {});
    });
  }, [hostingCode, navigation]);

  // The player's own result first, then the board slides in by itself (the standings in a tournament).
  const resultsCode = step.kind === 'results' ? step.code : null;
  const meFinished = !!results?.players.some((player) => player.isMe && player.finished);
  const boardView: ResultsView = results?.overall?.length && results.round > 1 ? 'overall' : 'game';
  useEffect(() => {
    if (!resultsCode || !meFinished || chosenView?.code === resultsCode) return undefined;
    const timer = setTimeout(() => {
      setChosenView((current) => (current?.code === resultsCode ? current : { code: resultsCode, view: boardView }));
    }, OWN_RESULT_MS);
    return () => clearTimeout(timer);
  }, [boardView, chosenView?.code, meFinished, resultsCode]);

  // When the host opens the next game, players on the results go to its waiting room by themselves.
  const autoNextRef = useRef<string | null>(null);
  const nextCode = step.kind === 'results' && results && !results.isCreator ? results.next?.code ?? null : null;
  useEffect(() => {
    if (!nextCode || !isFocused || autoNextRef.current === nextCode) return;
    autoNextRef.current = nextCode;
    void join(nextCode);
  }, [isFocused, join, nextCode]);

  const card = [styles.card, { backgroundColor: colors.card, borderColor: colors.border }];
  const hero = [styles.card, styles.hero, { backgroundColor: soft, borderColor: BATTLE_COLORS.fill }];

  const renderMessage = (icon: keyof typeof MaterialIcons.glyphMap, title: string, body: string, action?: { label: string; onPress: () => void }) => (
    <View style={[card, styles.centred]}>
      <View style={[styles.messageIcon, { backgroundColor: soft }]}>
        <MaterialIcons name={icon} size={30} color={ink} />
      </View>
      <Text style={[styles.cardTitle, styles.centredText, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.cardBody, styles.centredText, { color: colors.secondaryText }]}>{body}</Text>
      {action ? <ChunkyButton label={action.label} onPress={action.onPress} style={styles.fullWidth} /> : null}
    </View>
  );

  // The server says when the tournament is over; the host also knows from their own list of games.
  const isTournamentOver = (latest: BattleResults | null) =>
    !!latest && (tournamentIsOver(latest) || (!!tournament && series.length === 0 && !battleStillRunning(latest)));

  const renderViewTabs = (views: ResultsView[], current: ResultsView, isFinal: boolean, code: string) => {
    const labels: Record<ResultsView, string> = { me: 'You', game: 'This game', overall: isFinal ? 'Final' : 'Standings' };
    return (
      <View style={styles.tabs} accessibilityRole="tablist">
        {views.map((view) => {
          const active = view === current;
          return (
            <Pressable
              key={view}
              onPress={() => {
                triggerSelectionHaptic();
                setChosenView({ code, view });
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[
                styles.tab,
                { backgroundColor: active ? BATTLE_COLORS.button : colors.card, borderColor: active ? BATTLE_COLORS.button : colors.border },
              ]}
            >
              <Text style={[styles.tabText, { color: active ? '#FFFFFF' : colors.text }]} numberOfLines={1}>{labels[view]}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  };

  const renderGameChip = (game: BattleGameKind, topic?: string) => {
    const gameInk = isDarkMode ? BATTLE_GAME_LOOK[game].dark : BATTLE_GAME_LOOK[game].light;
    return (
      <View style={styles.gameChipWrap}>
        <View style={[styles.gameChip, { backgroundColor: `${gameInk}${isDarkMode ? '33' : '1F'}` }]}>
          <MaterialIcons name={BATTLE_GAME_LOOK[game].icon} size={16} color={gameInk} />
          <Text style={[styles.gameChipText, { color: gameInk }]}>{BATTLE_GAME_INFO[game].name}</Text>
        </View>
        {topic ? <Text style={[styles.gameTopic, { color: colors.text }]} numberOfLines={2}>{topic}</Text> : null}
      </View>
    );
  };

  const renderNextGameChoice = (roomCode: string) => (
    <View style={hero}>
      {series.length > 0 ? (
        <>
          <Text style={[styles.heroLabel, { color: colors.secondaryText }]}>
            {tournament
              ? `Next · game ${tournament.races - series.length + 1} of ${tournament.races}`
              : `Next · ${series.length} game${series.length > 1 ? 's' : ''} left`}
          </Text>
          {renderGameChip(series[0].game, series[0].lessonTitle)}
          <ChunkyButton label="Start the next game" icon="skip-next" onPress={() => playNextInSeries(roomCode)} style={styles.fullWidth} />
        </>
      ) : (
        <Text style={[styles.cardTitle, styles.centredText, { color: colors.text }]}>Play another game?</Text>
      )}
      <Text style={[styles.hint, { color: colors.secondaryText }]}>
        Players stay on their screen and go to the next game by themselves. No new code.
      </Text>
      {series.length > 0 && !otherGamesOpen ? (
        <ChunkyButton label="Pick another game" variant="secondary" onPress={() => setOtherGamesOpen(true)} style={styles.fullWidth} />
      ) : (
        <StartBattleChoices onPick={(game) => openTopicPicker(game, roomCode)} onPickTheme={() => openThemePicker()} />
      )}
    </View>
  );

  // A player between games: what comes next, and that they need do nothing.
  const renderNextGameReady = (latest: BattleResults) => {
    const next = latest.next;
    if (latest.isCreator) return null;
    if (!next && !battleWaitingForNext(latest)) return null;
    const games = latest.tournament?.games;
    const coming = next?.round ?? latest.round + 1;
    return (
      <View style={[styles.nextStrip, { backgroundColor: soft, borderColor: BATTLE_COLORS.fill }]} accessibilityLiveRegion="polite">
        <ActivityIndicator color={ink} size="small" />
        <View style={styles.shrink}>
          <Text style={[styles.nextTitle, { color: colors.text }]}>
            {next ? 'Going to the next game...' : games && coming <= games ? `Game ${coming} of ${games} is next` : 'Next game coming'}
          </Text>
          <Text style={[styles.cardBody, { color: colors.secondaryText }]}>Stay here: it starts by itself.</Text>
        </View>
      </View>
    );
  };

  const renderLobbyPlayers = (emptyLine: string) => {
    const players = lobby?.players ?? [];
    return (
      <View style={card}>
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Players</Text>
          {players.length > 0 ? (
            <View style={[styles.countBadge, { backgroundColor: soft }]}>
              <Text style={[styles.countText, { color: ink }]}>{players.length}</Text>
            </View>
          ) : null}
        </View>
        {players.length > 0 ? <LobbyPlayers players={players} /> : (
          <View style={styles.emptyPlayers}>
            <ActivityIndicator color={ink} size="small" />
            <Text style={[styles.cardBody, { color: colors.secondaryText }]}>{emptyLine}</Text>
          </View>
        )}
      </View>
    );
  };

  // While a game runs, the host keeps the code in view so late players can still join.
  const renderLateJoinCode = (latest: BattleResults | null) => {
    if (!latest?.isCreator || serverNow(latest.clockOffsetMs) > latest.closesAt) return null;
    return (
      <View style={hero}>
        <Text style={[styles.heroLabel, { color: colors.secondaryText }]}>Code</Text>
        <CodeTiles code={latest.roomCode} />
        <CountdownPill serverTime={latest.closesAt} clockOffsetMs={latest.clockOffsetMs} label="Late players can join for" />
      </View>
    );
  };

  const renderJoin = () => {
    const ready = isCompleteBattleCode(typedCode);
    const submit = () => ready && void join(typedCode);
    return (
      <View>
        <BattleBanner title="Battle!" line="Same questions for everyone. One try each." />
        <CodeEntryCard
          value={typedCode}
          onChange={(value) => setTypedCode(cleanBattleCode(value))}
          onSubmit={submit}
          onPasted={(pasted) => (isGuest ? setTypedCode(pasted) : void join(pasted))}
          submitLabel="Play"
        >
          {isGuest ? <GuestNameCard identity={guestIdentity} onChange={setGuestIdentity} /> : null}
        </CodeEntryCard>
        {isGuest ? (
          <View style={card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Start your own battle</Text>
            <Text style={[styles.cardBody, { color: colors.secondaryText }]}>
              Sign in to start battles and keep your name and avatar. Guests can join only.
            </Text>
            <ChunkyButton label="Sign in" variant="secondary" icon="login" onPress={() => navigation.navigate('Account')} />
          </View>
        ) : (
          <>
            <Text style={[styles.sectionHeading, { color: colors.text }]} accessibilityRole="header">Start a battle</Text>
            <StartBattleChoices onPick={(game) => openTopicPicker(game)} onPickTheme={() => openThemePicker()} />
          </>
        )}
      </View>
    );
  };

  const renderContent = () => {
    if (!isConfigured) {
      return renderMessage('cloud-off', 'Battles are not open', 'Battles need the Ellie server, which this version does not reach.');
    }
    // Without an account: joining as a guest, once guests are open. Starting always needs an account.
    if (!session && (!GUEST_BATTLES_OPEN || params?.start)) {
      return renderMessage(
        'login',
        params?.start ? 'Sign in to start a battle' : 'Sign in to battle',
        'Battles are played with your Ellie account, so everyone can see who won.',
        { label: 'Sign in', onPress: () => navigation.navigate('Account') }
      );
    }

    switch (step.kind) {
      case 'busy':
        return (
          <View style={styles.busy}>
            <ActivityIndicator color={ink} size="large" />
            <Text style={[styles.cardBody, { color: colors.secondaryText }]} accessibilityLiveRegion="polite">{step.label}</Text>
          </View>
        );
      case 'error':
        return renderMessage('error-outline', 'Battle', step.message, step.retry
          ? { label: 'Try again', onPress: step.retry }
          : { label: 'Enter a code', onPress: () => setStep({ kind: 'enterCode' }) });
      case 'enterCode':
        return renderJoin();
      case 'ready':
      {
        const gameKind = results?.game ?? 'matching';
        const codeCard = (
          <View style={hero}>
            <Text style={[styles.heroLabel, { color: colors.secondaryText }]}>
              {tournament
                ? `${tournament.title} · game ${tournament.races - series.length} of ${tournament.races}`
                : step.round > 1 ? `Game ${step.round} · same code` : 'Join with this code'}
            </Text>
            <CodeTiles code={step.roomCode} />
            <CountdownPill serverTime={step.closesAt} clockOffsetMs={step.clockOffsetMs} label="Open for" />
            {renderGameChip(gameKind, results?.lessonTitle)}
            <Text style={[styles.hint, { color: colors.secondaryText }]}>
              {`${BATTLE_GAME_INFO[gameKind].summary} Time + 5 s per ${BATTLE_GAME_INFO[gameKind].mistake}.`}
            </Text>
            <ChunkyButton label="Start and play" icon="play-arrow" onPress={() => void startGame(step.code, true)} style={styles.fullWidth} />
            <ChunkyButton
              label="Start, I'm only hosting"
              icon="cast-for-education"
              variant="secondary"
              onPress={() => void startGame(step.code, false)}
              style={styles.fullWidth}
            />
            {canShareCode ? (
              <ChunkyButton
                label="Share the code"
                icon="share"
                variant="secondary"
                onPress={() => void Share.share({ message: battleShareMessage(step.roomCode, results?.game, results?.lessonTitle) }).catch(() => {})}
                style={styles.fullWidth}
              />
            ) : null}
          </View>
        );
        const players = renderLobbyPlayers(step.round > 1 ? 'Players come back by themselves...' : 'Waiting for players to join...');
        return sideways ? (
          <View style={styles.columns}>
            <View style={styles.column}>{codeCard}</View>
            <View style={styles.column}>{players}</View>
          </View>
        ) : (
          <View>
            {codeCard}
            {players}
          </View>
        );
      }
      case 'lobby':
        return (
          <View>
            <View style={hero}>
              <Text style={[styles.heroTitle, { color: colors.text }]}>{"You're in!"}</Text>
              {renderGameChip(step.game.game, step.game.lessonTitle)}
              <View style={styles.waitingRow}>
                <ActivityIndicator color={ink} size="small" />
                <Text style={[styles.cardBody, { color: colors.secondaryText }]} accessibilityLiveRegion="polite">
                  Waiting for the host to start...
                </Text>
              </View>
              <Text style={[styles.heroLabel, { color: colors.secondaryText }]}>Code</Text>
              <CodeTiles code={step.game.roomCode} />
            </View>
            {renderLobbyPlayers('Joining...')}
          </View>
        );
      case 'playing':
      {
        const onFinished = (timeMs: number, mistakes: number) => handleFinished(step.game.code, timeMs, mistakes);
        const game = step.game.game === 'writing'
          ? <BattleWritingGame game={step.game} onFinished={onFinished} />
          : step.game.game === 'grammar'
            ? <BattleGrammarGame game={step.game} onFinished={onFinished} />
            : <BattleMatchingGame game={step.game} onFinished={onFinished} />;
        return <BattleStartGate key={step.game.code} game={step.game}>{game}</BattleStartGate>;
      }
      case 'results':
      {
        const roomCode = results?.roomCode || step.code;
        const isHost = !!results?.isCreator;
        const hostingOnly = isHost && !!results && !results.players.some((player) => player.isMe);
        const isFinal = isTournamentOver(results);
        // Everyone who joined has finished (or run out of time).
        const gameDone = !!results && results.players.length > 0 && !battleStillRunning(results);
        const hasOverall = !!results?.overall?.length && results.round > 1;
        const views: ResultsView[] = [...(hostingOnly ? [] : ['me' as const]), 'game', ...(hasOverall ? ['overall' as const] : [])];
        // A player starts on their own place; the host watches the game's board, then the standings once it is over.
        const defaultView: ResultsView = hostingOnly ? (gameDone && hasOverall ? 'overall' : 'game') : 'me';
        const view = chosenView?.code === step.code && views.includes(chosenView.view) ? chosenView.view : defaultView;
        return (
          <View>
            {results ? renderNextGameReady(results) : null}
            {isHost && gameDone && !isFinal ? renderNextGameChoice(roomCode) : null}
            {gameDone || isFinal ? null : renderLateJoinCode(results)}
            {views.length > 1 ? renderViewTabs(views, view, isFinal, step.code) : null}
            {unsentResult ? (
              <ChunkyButton
                label="Send my result again"
                icon="refresh"
                onPress={() => {
                  triggerSelectionHaptic();
                  void sendResult(unsentResult);
                }}
                style={styles.resendButton}
              />
            ) : null}
            <BattleResultsView
              results={results}
              code={roomCode}
              show={view === 'overall' ? 'none' : view}
              error={sendError ?? resultsError}
              countdown={results ? (
                battleStillRunning(results)
                  ? <CountdownPill serverTime={results.finishBy} clockOffsetMs={results.clockOffsetMs} label="Results final in" closedLabel="Final results" />
                  : <InfoPill icon="check-circle">Final results</InfoPill>
              ) : null}
            />
            {view === 'overall' && results?.overall ? (
              <OverallStandings key={step.code} rows={results.overall} games={results.round} final={isFinal} />
            ) : null}
            {isHost && !gameDone && !isFinal ? renderNextGameChoice(roomCode) : null}
            <View style={styles.actions}>
              {isHost ? (
                <ChunkyButton label="Done" variant="secondary" onPress={() => navigation.goBack()} style={styles.flexButton} />
              ) : waitingInRoom ? (
                <ChunkyButton label="Leave the battle" variant="secondary" icon="logout" onPress={() => navigation.goBack()} style={styles.flexButton} />
              ) : (
                <>
                  <ChunkyButton label="Another battle" variant="secondary" icon="bolt" onPress={playAnother} style={styles.flexButton} />
                  <ChunkyButton label="Done" onPress={() => navigation.goBack()} style={styles.flexButton} />
                </>
              )}
            </View>
          </View>
        );
      }
      default:
        return null;
    }
  };

  const isPlaying = step.kind === 'playing';

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingTop: topInset, paddingBottom: insets.bottom + 40 }}
      scrollEnabled={!isPlaying}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.wrap, sideways ? { maxWidth: isPlaying && step.game.game === 'matching' ? 1000 : step.kind === 'ready' ? 1000 : 720 } : null]}>
        <BackButton onPress={() => navigation.goBack()} />
        {!isPlaying && step.kind !== 'enterCode' && (
          <View style={styles.titleRow}>
            <View style={[styles.titleBadge, { backgroundColor: BATTLE_COLORS.fill, boxShadow: `0px 3px 0px ${BATTLE_COLORS.edge}` }]}>
              <MaterialIcons name="bolt" size={24} color="#FFFFFF" />
            </View>
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">Battle</Text>
          </View>
        )}
        {renderContent()}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  wrap: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 16 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, marginBottom: 16 },
  titleBadge: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 30, fontWeight: '900' },
  busy: { alignItems: 'center', gap: 12, marginTop: 56 },
  card: { borderWidth: 1, borderRadius: 22, padding: 18, marginBottom: 14, gap: 12 },
  hero: { borderWidth: 2, alignItems: 'stretch' },
  heroTitle: { fontSize: 24, fontWeight: '900', textAlign: 'center' },
  heroLabel: { fontSize: 14, fontWeight: '800', textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1 },
  centred: { alignItems: 'center' },
  centredText: { textAlign: 'center' },
  fullWidth: { alignSelf: 'stretch' },
  messageIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 20, fontWeight: '900' },
  cardBody: { fontSize: 15, lineHeight: 21 },
  strong: { fontWeight: '900' },
  countBadge: { borderRadius: 999, minWidth: 28, paddingHorizontal: 8, paddingVertical: 2, alignItems: 'center' },
  countText: { fontSize: 14, fontWeight: '900' },
  emptyPlayers: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  waitingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  shrink: { flexShrink: 1 },
  hint: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  resendButton: { marginBottom: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  flexButton: { flexGrow: 1, flexBasis: 160 },
  gameWrap: { gap: 6 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
  column: { flex: 1, minWidth: 0 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tab: { flex: 1, minHeight: 44, borderWidth: 2, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  tabText: { fontSize: 15, fontWeight: '900' },
  nextStrip: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderRadius: 18, padding: 14, marginBottom: 14 },
  nextTitle: { fontSize: 17, fontWeight: '900' },
  seriesNext: { gap: 8, marginBottom: 4 },
  sectionHeading: { fontSize: 20, fontWeight: '900', marginBottom: 12 },
  gameChipWrap: { alignItems: 'center', gap: 6 },
  gameChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  gameChipText: { fontSize: 14, fontWeight: '900' },
  gameTopic: { fontSize: 20, fontWeight: '900', textAlign: 'center' },
});
