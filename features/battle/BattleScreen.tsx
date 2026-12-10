// A battle: everyone plays the same Matching boards and is ranked on time plus 5 seconds for each wrong match.
// Opened from a vocabulary lesson ("Battle", to start one and share its code) or from Challenges
// (to join with a code, or to pick a topic and start one).
// Steps: start (the code to share, then Play) or join (type the code) -> play -> results, which refresh while
// the battle runs. See battleLogic.ts and supabase/migrations/20261210100000_battles.sql.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import type { RootStackParamList } from '../../types/navigationTypes';
import type { Word } from '../../types/VocabularyTypes';
import Text from '../shared/ThemedText';
import BackButton from '../shared/BackButton';
import { getTopSafeAreaInset } from '../shared/responsiveLayout';
import { triggerSelectionHaptic, triggerSuccessHaptic } from '../shared/haptics';
import { useTheme } from '../settings/ThemeContext';
import { useAccount } from '../account/AccountContext';
import VocabularyMatching from '../vocabulary/VocabularyMatching';
import { useVocabularyGame } from '../vocabulary/useVocabularyGame';
import { createBattle, fetchBattleResults, finishBattle, joinBattle } from './battleApi';
import {
  BATTLE_PAIRS_PER_SET,
  BATTLE_REFRESH_MS,
  battleErrorMessage,
  battleStillRunning,
  cleanBattleCode,
  formatBattleTime,
  formatCountdown,
  isCompleteBattleCode,
  secondsUntil,
  type BattleGame,
  type BattleResults,
} from './battleLogic';

type BattleTopic = { lessonTitle: string; words: { english: string; french: string }[] };

type Step =
  | { kind: 'enterCode' }
  | { kind: 'busy'; label: string }
  | { kind: 'ready'; code: string; closesAt: number; clockOffsetMs: number }
  | { kind: 'playing'; game: BattleGame }
  | { kind: 'results'; code: string }
  | { kind: 'error'; message: string; retry?: () => void };

const BLUE = '#1C7ED6';

// Seconds left, refreshed every second while shown.
const useSecondsLeft = (serverTime: number, clockOffsetMs: number) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return secondsUntil(serverTime, clockOffsetMs, now);
};

function Countdown({ serverTime, clockOffsetMs, label, color }: { serverTime: number; clockOffsetMs: number; label: string; color: string }) {
  const seconds = useSecondsLeft(serverTime, clockOffsetMs);
  return (
    <Text style={[styles.countdown, { color }]} accessibilityLiveRegion="polite">
      {seconds > 0 ? `${label} ${formatCountdown(seconds)}` : 'Closed'}
    </Text>
  );
}

function BattleGameView({ game, onFinished }: { game: BattleGame; onFinished: (timeMs: number, mistakes: number) => void }) {
  const { colors, isDarkMode } = useTheme();
  const { height } = useWindowDimensions();
  const words = useMemo<Word[]>(() => game.words.map((word) => ({ english: word.english, french: word.french })), [game.words]);
  const {
    gameState,
    matchingGamePairs,
    initializeGameSet,
    handleCardPress,
    commitPendingMatchingXp,
    matchingSessionXp,
    lastMatchingXpGain,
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
    // The usual Matching XP, the same as playing the lesson; winning adds none.
    void commitPendingMatchingXp();
    onFinished(gameState.timer, matchingMistakeCount);
  }, [commitPendingMatchingXp, gameState.hasCompletedOnce, gameState.timer, matchingMistakeCount, onFinished]);

  return (
    <View style={styles.gameWrap}>
      <Text style={[styles.gameTitle, { color: colors.text }]} numberOfLines={1}>{game.lessonTitle}</Text>
      <Text style={[styles.gameHint, { color: colors.secondaryText }]}>
        Wrong matches: {matchingMistakeCount} (+5 s each)
      </Text>
      <VocabularyMatching
        gameState={gameState}
        matchingGamePairs={matchingGamePairs}
        onCardPress={handleCardPress}
        colors={colors}
        isDarkMode={isDarkMode}
        words={words}
        timerMode
        matchingSessionXp={matchingSessionXp}
        lastMatchingXpGain={lastMatchingXpGain}
        availableHeight={Math.max(320, height - 260)}
        pairsPerSet={game.pairsPerSet}
      />
    </View>
  );
}

export default function BattleScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Battle'>>();
  const params = route.params;
  const insets = useSafeAreaInsets();
  const { colors, isAndroidStatusBarEnabled } = useTheme();
  const { session, isConfigured } = useAccount();
  const topInset = getTopSafeAreaInset(Platform.OS, insets.top, isAndroidStatusBarEnabled);

  const [step, setStep] = useState<Step>(() =>
    params?.start ? { kind: 'busy', label: 'Starting the battle...' } : { kind: 'enterCode' }
  );
  const [typedCode, setTypedCode] = useState(cleanBattleCode(params?.code ?? ''));
  const [results, setResults] = useState<BattleResults | null>(null);
  const [resultsError, setResultsError] = useState<string | null>(null);
  const startedRef = useRef<BattleTopic | null>(null);

  const start = useCallback(async (topic: BattleTopic) => {
    triggerSelectionHaptic();
    setStep({ kind: 'busy', label: 'Starting the battle...' });
    try {
      const code = await createBattle(topic.lessonTitle, topic.words, BATTLE_PAIRS_PER_SET);
      const first = await fetchBattleResults(code);
      setResults(first);
      setStep({ kind: 'ready', code, closesAt: first.closesAt, clockOffsetMs: first.clockOffsetMs });
    } catch (error) {
      setStep({ kind: 'error', message: (error as Error).message || battleErrorMessage(error), retry: () => void start(topic) });
    }
  }, []);

  useEffect(() => {
    if (!session || !params?.start || startedRef.current === params.start) return;
    startedRef.current = params.start;
    void start(params.start);
  }, [params?.start, session, start]);

  const openTopicPicker = useCallback(() => {
    triggerSelectionHaptic();
    navigation.navigate('BattleTopicPicker', { pickForBattle: true });
  }, [navigation]);

  const join = useCallback(async (code: string) => {
    triggerSelectionHaptic();
    setStep({ kind: 'busy', label: 'Joining...' });
    try {
      const game = await joinBattle(code);
      setStep({ kind: 'playing', game });
    } catch (error) {
      setStep({ kind: 'error', message: (error as Error).message || battleErrorMessage(error) });
    }
  }, []);

  const loadResults = useCallback(async (code: string) => {
    try {
      setResults(await fetchBattleResults(code));
      setResultsError(null);
    } catch (error) {
      setResultsError((error as Error).message || battleErrorMessage(error));
    }
  }, []);

  const handleFinished = useCallback(async (code: string, timeMs: number, mistakes: number) => {
    triggerSuccessHaptic();
    setStep({ kind: 'results', code });
    try {
      await finishBattle(code, timeMs, mistakes);
    } catch (error) {
      setResultsError((error as Error).message || battleErrorMessage(error));
    }
    await loadResults(code);
  }, [loadResults]);

  // Results refresh while someone could still finish, on the start screen and after playing.
  const watchedCode = step.kind === 'ready' || step.kind === 'results' ? step.code : null;
  const keepRefreshing = watchedCode != null && (results == null || battleStillRunning(results));
  useEffect(() => {
    if (!watchedCode || !keepRefreshing) return undefined;
    const id = setInterval(() => void loadResults(watchedCode), BATTLE_REFRESH_MS);
    return () => clearInterval(id);
  }, [keepRefreshing, loadResults, watchedCode]);

  const renderCard = (title: string, body: string, action?: { label: string; onPress: () => void }) => (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.cardTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.cardBody, { color: colors.secondaryText }]}>{body}</Text>
      {action ? (
        <Pressable onPress={action.onPress} style={[styles.button, { backgroundColor: BLUE }]} accessibilityRole="button">
          <Text style={styles.buttonText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const renderPlayers = () => {
    if (!results) return null;
    if (results.players.length === 0) {
      return <Text style={[styles.cardBody, { color: colors.secondaryText }]}>Nobody has joined yet.</Text>;
    }
    let place = 0;
    return results.players.map((player, index) => {
      if (player.finished) place += 1;
      return (
        <View
          key={`${player.name}-${index}`}
          style={[
            styles.row,
            { borderColor: colors.border },
            player.isMe && { backgroundColor: colors.primarySoft },
          ]}
          accessible
          accessibilityLabel={player.finished
            ? `${place}. ${player.name}, ${formatBattleTime(player.scoreMs ?? 0)}`
            : `${player.name}, still playing`}
        >
          <Text style={[styles.place, { color: colors.text }]}>{player.finished ? `${place}.` : '...'}</Text>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {player.name}{player.isMe ? ' (you)' : ''}
          </Text>
          {player.finished ? (
            <View style={styles.scoreBox}>
              <Text style={[styles.score, { color: colors.text }]}>{formatBattleTime(player.scoreMs ?? 0)}</Text>
              <Text style={[styles.scoreDetail, { color: colors.secondaryText }]}>
                {formatBattleTime(player.timeMs ?? 0)} + {player.mistakes ?? 0} wrong
              </Text>
            </View>
          ) : (
            <Text style={[styles.scoreDetail, { color: colors.secondaryText }]}>playing</Text>
          )}
        </View>
      );
    });
  };

  const renderContent = () => {
    if (!isConfigured || !session) {
      return renderCard(
        'Sign in to battle',
        'Battles are played with your Ellie account, so everyone can see who won.',
        isConfigured ? { label: 'Sign in', onPress: () => navigation.navigate('Account') } : undefined
      );
    }

    switch (step.kind) {
      case 'busy':
        return <ActivityIndicator style={styles.loading} color={BLUE} accessibilityLabel={step.label} />;
      case 'error':
        return renderCard('Battle', step.message, step.retry
          ? { label: 'Try again', onPress: step.retry }
          : { label: 'Enter a code', onPress: () => setStep({ kind: 'enterCode' }) });
      case 'enterCode': {
        const ready = isCompleteBattleCode(typedCode);
        return (
          <View>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Join a battle</Text>
              <Text style={[styles.cardBody, { color: colors.secondaryText }]}>
                Type the code from the player who started it. You get one try, and the clock starts at once.
              </Text>
              <TextInput
                value={typedCode}
                onChangeText={(value) => setTypedCode(cleanBattleCode(value))}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={8}
                placeholder="CODE"
                placeholderTextColor={colors.secondaryText}
                style={[styles.codeInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                accessibilityLabel="Battle code"
                returnKeyType="go"
                onSubmitEditing={() => ready && void join(typedCode)}
              />
              <Pressable
                onPress={() => void join(typedCode)}
                disabled={!ready}
                style={[styles.button, { backgroundColor: BLUE, opacity: ready ? 1 : 0.45 }]}
                accessibilityRole="button"
                accessibilityState={{ disabled: !ready }}
              >
                <Text style={styles.buttonText}>Play</Text>
              </Pressable>
            </View>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Start a battle</Text>
              <Text style={[styles.cardBody, { color: colors.secondaryText }]}>
                Pick a topic, then share the code with your classmates. The battle stays open for 5 minutes.
              </Text>
              <Pressable onPress={openTopicPicker} style={[styles.button, { backgroundColor: BLUE }]} accessibilityRole="button">
                <Text style={styles.buttonText}>Choose a topic</Text>
              </Pressable>
            </View>
          </View>
        );
      }
      case 'ready':
        return (
          <View>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.cardBody, { color: colors.secondaryText }]}>Share this code</Text>
              <Text style={[styles.code, { color: colors.text }]} accessibilityLabel={`Code ${step.code.split('').join(' ')}`} selectable>
                {step.code}
              </Text>
              <Countdown serverTime={step.closesAt} clockOffsetMs={step.clockOffsetMs} label="Open for" color={colors.secondaryText} />
              <Text style={[styles.cardBody, { color: colors.secondaryText }]}>
                {results?.lessonTitle ?? 'Battle'}: Matching, same words for everyone. Time + 5 s per wrong match. One try each.
              </Text>
              <Pressable onPress={() => void join(step.code)} style={[styles.button, { backgroundColor: BLUE }]} accessibilityRole="button">
                <Text style={styles.buttonText}>Play</Text>
              </Pressable>
            </View>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Players</Text>
              {renderPlayers()}
            </View>
          </View>
        );
      case 'playing':
        return <BattleGameView game={step.game} onFinished={(timeMs, mistakes) => void handleFinished(step.game.code, timeMs, mistakes)} />;
      case 'results':
        return (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>{results?.lessonTitle ?? 'Battle'} · {step.code}</Text>
            {results ? (
              battleStillRunning(results)
                ? <Countdown serverTime={results.finishBy} clockOffsetMs={results.clockOffsetMs} label="Results final in" color={colors.secondaryText} />
                : <Text style={[styles.countdown, { color: colors.secondaryText }]}>Final results</Text>
            ) : (
              <ActivityIndicator color={BLUE} accessibilityLabel="Loading the results" />
            )}
            {resultsError ? <Text style={[styles.cardBody, { color: colors.dangerText }]}>{resultsError}</Text> : null}
            {renderPlayers()}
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
            <MaterialIcons name="bolt" size={28} color={BLUE} />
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
  wrap: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 16 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, marginBottom: 14 },
  title: { fontSize: 30, fontWeight: '800' },
  loading: { marginTop: 48 },
  card: { borderWidth: 1, borderRadius: 18, padding: 18, marginBottom: 14, gap: 10 },
  cardTitle: { fontSize: 20, fontWeight: '800' },
  cardBody: { fontSize: 15, lineHeight: 21 },
  code: { fontSize: 48, fontWeight: '900', letterSpacing: 8, textAlign: 'center', marginVertical: 4 },
  codeInput: {
    borderWidth: 1,
    borderRadius: 14,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 8,
    textAlign: 'center',
    paddingVertical: 12,
  },
  countdown: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  button: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 8, borderTopWidth: 1, borderRadius: 10 },
  place: { width: 30, fontSize: 16, fontWeight: '800' },
  name: { flex: 1, fontSize: 16, fontWeight: '700' },
  scoreBox: { alignItems: 'flex-end' },
  score: { fontSize: 16, fontWeight: '800' },
  scoreDetail: { fontSize: 12 },
  gameWrap: { gap: 4 },
  gameTitle: { fontSize: 20, fontWeight: '800', marginTop: 6 },
  gameHint: { fontSize: 13, marginBottom: 6 },
});
