// A battle: everyone plays the same game (Matching boards, Writing words or Grammar questions) and is ranked on
// time plus 5 seconds for each mistake. Opened from a vocabulary lesson ("Battle", to start one and share its
// code) or from Challenges (to join with a code, or to pick a game and a topic and start one). Without an account, a player joins as a guest
// under a drawn name and avatar (GUEST_BATTLES_OPEN); starting a battle needs an account.
// Steps: start (the code to share, then Play) or join (type the code) -> play -> results, which refresh while
// the battle runs. See battleLogic.ts and the battle migrations in supabase/migrations.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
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
import { BattleRequestError, createBattle, fetchBattleResults, finishBattle, joinBattle, leaveBattle, type BattleAs } from './battleApi';
import BattleResultsView from './BattleResultsView';
import BattleWritingGame from './BattleWritingGame';
import BattleGrammarGame from './BattleGrammarGame';
import {
  BATTLE_COLORS,
  BATTLE_GAME_LOOK,
  BattleGameHeader,
  ChunkyButton,
  CodeInput,
  PasteCodeButton,
  CodeTiles,
  CountdownPill,
  GuestNameCard,
  InfoPill,
  OverallStandings,
  PlayerRow,
  StartBattleChoices,
  useBattleInk,
} from './BattleParts';
import {
  BATTLE_GAME_INFO,
  BATTLE_PAIRS_PER_SET,
  battleRefreshDelayMs,
  battleResultsSignature,
  battleErrorMessage,
  battleStillRunning,
  battleWaitingForNext,
  cleanBattleCode,
  isCompleteBattleCode,
  type BattleGame,
  type BattleGameKind,
  type BattleResults,
  type BattleTopic,
} from './battleLogic';
import { randomGuestIdentity, type GuestIdentity } from './guestIdentity';

type Step =
  | { kind: 'enterCode' }
  | { kind: 'busy'; label: string }
  | { kind: 'ready'; code: string; roomCode: string; round: number; closesAt: number; clockOffsetMs: number }
  | { kind: 'playing'; game: BattleGame }
  | { kind: 'results'; code: string }
  | { kind: 'error'; message: string; retry?: () => void };

type FinishedResult = { code: string; timeMs: number; mistakes: number };

// A result that does not reach the server is sent again: 3 tries, 1.5 s then 3 s apart.
const FINISH_TRIES = 3;
const FINISH_RETRY_MS = 1500;
// A guest whose drawn name is taken in this battle draws again, this many times.
const NAME_TRIES = 3;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
// The server's reason for refusing, or null when it was not reached.
const reasonOf = (error: unknown) => (error instanceof BattleRequestError ? error.reason : null);
const messageOf = (error: unknown) => (error as Error)?.message || battleErrorMessage(error);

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
  const [resultsError, setResultsError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [unsentResult, setUnsentResult] = useState<FinishedResult | null>(null);
  const startedRef = useRef<BattleTopic | null>(null);
  const [series, setSeries] = useState<BattleTopic[]>([]);
  const [tournament, setTournament] = useState<{ title: string; races: number } | null>(null);
  const resultsRef = useRef(results);
  resultsRef.current = results;
  const resultsSignatureRef = useRef('');

  const start = useCallback(async (topic: BattleTopic) => {
    triggerSelectionHaptic();
    setStep({ kind: 'busy', label: topic.room ? 'Starting the next game...' : 'Starting the battle...' });
    setResultsError(null);
    setSendError(null);
    setUnsentResult(null);
    try {
      const code = await createBattle(topic, BATTLE_PAIRS_PER_SET);
      const first = await fetchBattleResults(code);
      setResults(first);
      setStep({
        kind: 'ready',
        code,
        roomCode: first.roomCode || code,
        round: first.round,
        closesAt: first.closesAt,
        clockOffsetMs: first.clockOffsetMs,
      });
    } catch (error) {
      setStep({ kind: 'error', message: messageOf(error), retry: () => void start(topic) });
    }
  }, []);

  useEffect(() => {
    if (!session || !params?.start || startedRef.current === params.start) return;
    startedRef.current = params.start;
    setSeries(params.series ?? []);
    setTournament(params.cup ?? null);
    void start(params.start);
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
        setStep({ kind: 'playing', game });
        return;
      } catch (error) {
        if (reasonOf(error) === 'battle_name_taken' && attempt < NAME_TRIES) {
          identity = randomGuestIdentity(identity);
          setGuestIdentity(identity);
          continue;
        }
        // Joining again is safe (the server gives the same game back), so a lost connection can be retried.
        const unreached = reasonOf(error) == null;
        setStep({ kind: 'error', message: messageOf(error), retry: unreached ? () => void join(code) : undefined });
        return;
      }
    }
  }, [battleAs, guestIdentity]);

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
  usePreventRemove(step.kind === 'playing', ({ data }) => {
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
  const watchedCode = step.kind === 'ready' || step.kind === 'results' ? step.code : null;
  const keepRefreshing = watchedCode != null && (results == null || worthRefreshing(results));
  useEffect(() => {
    if (!watchedCode || !keepRefreshing || !isFocused || !appActive) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    // Back on the screen: catch up at the normal pace.
    unchangedRefreshesRef.current = 0;
    const schedule = () => {
      timer = setTimeout(async () => {
        const latest = resultsRef.current;
        if (stopped || (latest && !worthRefreshing(latest))) return;
        await loadResults(watchedCode);
        if (!stopped) schedule();
      }, battleRefreshDelayMs(unchangedRefreshesRef.current));
    };
    schedule();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [appActive, isFocused, keepRefreshing, loadResults, watchedCode]);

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

  const renderPlayers = () => {
    if (!results) return null;
    if (results.players.length === 0) {
      return (
        <View style={styles.emptyPlayers}>
          <ActivityIndicator color={ink} size="small" />
          <Text style={[styles.cardBody, { color: colors.secondaryText }]}>Nobody has joined yet.</Text>
        </View>
      );
    }
    let place = 0;
    return results.players.map((player, index) => {
      if (player.finished) place += 1;
      return <PlayerRow key={`${player.name}-${index}`} player={player} place={player.finished ? place : null} />;
    });
  };

  const renderOverall = (latest: BattleResults | null) =>
    latest?.overall && latest.overall.length > 0 && latest.round > 1
      ? <OverallStandings rows={latest.overall} games={latest.round} final={!!tournament && series.length === 0} />
      : null;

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
    <View style={card}>
      {series.length > 0 ? (
        <View style={styles.seriesNext}>
          <Text style={[styles.heroLabel, { color: colors.secondaryText }]}>
            {tournament
              ? `${tournament.title} · game ${tournament.races - series.length + 1} of ${tournament.races}`
              : `Series · ${series.length} game${series.length > 1 ? 's' : ''} left`}
          </Text>
          <ChunkyButton
            label={`Next: ${BATTLE_GAME_INFO[series[0].game].name} - ${series[0].lessonTitle}`}
            icon="skip-next"
            onPress={() => playNextInSeries(roomCode)}
            style={styles.fullWidth}
          />
        </View>
      ) : null}
      <Text style={[styles.cardTitle, { color: colors.text }]}>{series.length > 0 ? 'Or pick another game' : 'New game, same code'}</Text>
      <Text style={[styles.cardBody, { color: colors.secondaryText }]}>
        {`Pick the next game. Everyone uses ${roomCode} again, and players on the results screen get a Play button.`}
      </Text>
      <StartBattleChoices onPick={(game) => openTopicPicker(game, roomCode)} onPickTheme={() => openThemePicker(roomCode)} />
    </View>
  );

  const renderNextGameReady = (latest: BattleResults) => {
    const next = latest.next;
    if (!next || latest.isCreator) return null;
    return (
      <View style={hero}>
        <Text style={[styles.heroLabel, { color: colors.secondaryText }]}>{`Next game · Game ${next.round}`}</Text>
        {renderGameChip(next.game, next.lessonTitle)}
        <Text style={[styles.cardBody, styles.centredText, { color: colors.secondaryText }]}>
          One try, and the clock starts at once.
        </Text>
        <ChunkyButton label="Play" icon="play-arrow" onPress={() => void join(next.code)} style={styles.fullWidth} />
      </View>
    );
  };

  const renderJoin = () => {
    const ready = isCompleteBattleCode(typedCode);
    const submit = () => ready && void join(typedCode);
    return (
      <View>
        <View style={hero}>
          <Text style={[styles.heroTitle, { color: ink }]}>Join a battle</Text>
          <Text style={[styles.cardBody, styles.centredText, { color: colors.secondaryText }]}>
            Type the code from the player who started it. One try, and the clock starts at once.
          </Text>
          <CodeInput value={typedCode} onChange={(value) => setTypedCode(cleanBattleCode(value))} onSubmit={submit} />
          {!typedCode ? <PasteCodeButton onCode={setTypedCode} /> : null}
          {isGuest ? <GuestNameCard identity={guestIdentity} onChange={setGuestIdentity} /> : null}
          <ChunkyButton label="Play" icon="play-arrow" onPress={submit} disabled={!ready} style={styles.fullWidth} />
        </View>
        {isGuest ? (
          <View style={card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Start your own battle</Text>
            <Text style={[styles.cardBody, { color: colors.secondaryText }]}>
              Sign in to start battles and keep your name and avatar. Guests can join only.
            </Text>
            <ChunkyButton label="Sign in" variant="secondary" icon="login" onPress={() => navigation.navigate('Account')} />
          </View>
        ) : (
          <View style={card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Start a battle</Text>
            <Text style={[styles.cardBody, { color: colors.secondaryText }]}>
              Pick a game and a topic, then share the code with your classmates. The battle stays open for 5 minutes.
            </Text>
            <StartBattleChoices onPick={(game) => openTopicPicker(game)} onPickTheme={() => openThemePicker()} />
          </View>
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
        return (
          <View>
            <View style={hero}>
              <Text style={[styles.heroLabel, { color: colors.secondaryText }]}>
                {step.round > 1 ? `Same code · Game ${step.round}` : 'Share this code'}
              </Text>
              <CodeTiles code={step.roomCode} />
              <CountdownPill serverTime={step.closesAt} clockOffsetMs={step.clockOffsetMs} label="Open for" />
              {canShareCode ? (
                <ChunkyButton
                  label="Share the code"
                  icon="share"
                  variant="secondary"
                  onPress={() => void Share.share({ message: battleShareMessage(step.roomCode, results?.game, results?.lessonTitle) }).catch(() => {})}
                  style={styles.fullWidth}
                />
              ) : null}
              {renderGameChip(results?.game ?? 'matching', results?.lessonTitle)}
              <Text style={[styles.cardBody, styles.centredText, { color: colors.secondaryText }]}>
                {`${BATTLE_GAME_INFO[results?.game ?? 'matching'].summary} Time + 5 s per ${BATTLE_GAME_INFO[results?.game ?? 'matching'].mistake}. One try each.`}
              </Text>
              <ChunkyButton label="Play" icon="play-arrow" onPress={() => void join(step.code)} style={styles.fullWidth} />
            </View>
            <View style={card}>
              <View style={styles.cardHeader}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>Players</Text>
                {results && results.players.length > 0 ? (
                  <View style={[styles.countBadge, { backgroundColor: soft }]}>
                    <Text style={[styles.countText, { color: ink }]}>{results.players.length}</Text>
                  </View>
                ) : null}
              </View>
              {renderPlayers()}
            </View>
            {renderOverall(results)}
            {results?.isCreator ? renderNextGameChoice(step.roomCode) : null}
          </View>
        );
      case 'playing':
      {
        const onFinished = (timeMs: number, mistakes: number) => handleFinished(step.game.code, timeMs, mistakes);
        if (step.game.game === 'writing') return <BattleWritingGame game={step.game} onFinished={onFinished} />;
        if (step.game.game === 'grammar') return <BattleGrammarGame game={step.game} onFinished={onFinished} />;
        return <BattleMatchingGame game={step.game} onFinished={onFinished} />;
      }
      case 'results':
        return (
          <View>
            {results ? renderNextGameReady(results) : null}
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
              code={results?.roomCode || step.code}
              error={sendError ?? resultsError}
              countdown={results ? (
                battleStillRunning(results)
                  ? <CountdownPill serverTime={results.finishBy} clockOffsetMs={results.clockOffsetMs} label="Results final in" closedLabel="Final results" />
                  : <InfoPill icon="check-circle">Final results</InfoPill>
              ) : null}
            />
            {renderOverall(results)}
            {results?.isCreator ? renderNextGameChoice(results.roomCode || step.code) : null}
            <View style={styles.actions}>
              <ChunkyButton label="Another battle" variant="secondary" icon="bolt" onPress={playAnother} style={styles.flexButton} />
              <ChunkyButton label="Done" onPress={() => navigation.goBack()} style={styles.flexButton} />
            </View>
          </View>
        );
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
      <View style={styles.wrap}>
        <BackButton onPress={() => navigation.goBack()} />
        {!isPlaying && (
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
  resendButton: { marginBottom: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  flexButton: { flexGrow: 1, flexBasis: 160 },
  gameWrap: { gap: 6 },
  seriesNext: { gap: 8, marginBottom: 4 },
  gameChipWrap: { alignItems: 'center', gap: 6 },
  gameChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  gameChipText: { fontSize: 14, fontWeight: '900' },
  gameTopic: { fontSize: 20, fontWeight: '900', textAlign: 'center' },
});
