// A Writing battle, laid out like the Write mode of a vocabulary lesson (TypingView): the progress bar, the
// figures on the right, "Translate to English", the word, the answer box with its hint bulb and the Check
// button. Answers are checked the lenient Typing way (no capitals, accents or "to"/"the" needed). A wrong answer,
// or a hint letter, is a mistake (+5 s); the player stays on the word until it is right, and after three wrong
// tries the answer is shown to copy. Same words, same order for everyone (the battle's seed). No XP; a word
// missed goes to the student's review list.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Text from '../shared/ThemedText';
import useReducedMotion from '../shared/useReducedMotion';
import { FRESH_COLORS, FRESH_COLORS_DARK } from '../shared/freshDirection';
import { triggerSuccessHaptic, triggerWarningHaptic } from '../shared/haptics';
import { useTheme } from '../settings/ThemeContext';
import { seededRandom } from '../vocabulary/vocabularyUtils';
import { typedAnswerIsClose, typedAnswerMatches } from '../vocabulary/useTypingGame';
import { recordReviewMistake } from '../vocabulary/reviewWordsStorage';
import { useSecondsLeft } from './BattleParts';
import { formatCountdown, type BattleGame, type BattleWord } from './battleLogic';
import { PRESSED_DIM } from '../shared/uiPrimitives';

// After this many wrong tries on a word, its answer is shown to copy.
const TRIES_BEFORE_ANSWER = 3;
// How long a right answer stays green before the next word.
const NEXT_WORD_MS = 450;

const primaryAnswer = (english: string) => english.split(/\s*[\/,]\s*/)[0].replace(/\([^)]*\)/g, '').trim();

export const writingOrder = (words: BattleWord[], seed: number) => {
  const random = seededRandom(seed);
  const order = [...words];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
};

// One figure of the row, as in Write: a small capital label over a bold number.
function Metric({ label, value, colour, labelColour }: { label: string; value: string; colour: string; labelColour: string }) {
  return (
    <View style={styles.metricCol}>
      <Text style={[styles.metricLabel, { color: labelColour }]}>{label}</Text>
      <Text style={[styles.metricValue, { color: colour }]}>{value}</Text>
    </View>
  );
}

export default function BattleWritingGame({ game, onFinished }: { game: BattleGame; onFinished: (timeMs: number, mistakes: number) => void }) {
  const { colors, isDarkMode } = useTheme();
  const reducedMotion = useReducedMotion();
  const fresh = isDarkMode ? FRESH_COLORS_DARK : FRESH_COLORS;
  const blue = fresh.exerciseBlue;
  const words = useMemo(() => writingOrder(game.words, game.seed), [game.words, game.seed]);
  const startedAtRef = useRef(Date.now());
  const inputRef = useRef<TextInput>(null);
  const shake = useRef(new Animated.Value(0)).current;
  const secondsLeft = useSecondsLeft(game.finishBy, game.clockOffsetMs);

  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState('');
  const [mistakes, setMistakes] = useState(0);
  const [wrongTries, setWrongTries] = useState(0);
  const [lettersShown, setLettersShown] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: 'right' | 'wrong' | 'close'; text: string } | null>(null);
  const lockedRef = useRef(false);
  const finishedRef = useRef(false);

  const word = words[index];
  const answer = word ? primaryAnswer(word.english) : '';
  const showAnswer = wrongTries >= TRIES_BEFORE_ANSWER;
  const canHint = !showAnswer && lettersShown < answer.length - 1;

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, [index]);

  const shakeInput = useCallback(() => {
    if (reducedMotion) return;
    shake.setValue(0);
    const native = Platform.OS !== 'web';
    Animated.sequence([
      Animated.timing(shake, { toValue: -8, duration: 45, useNativeDriver: native }),
      Animated.timing(shake, { toValue: 8, duration: 90, useNativeDriver: native }),
      Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: native }),
    ]).start();
  }, [reducedMotion, shake]);

  const missedRef = useRef(new Set<number>());
  const noteMissed = useCallback(() => {
    if (!word || missedRef.current.has(index)) return;
    missedRef.current.add(index);
    void recordReviewMistake({ english: word.english, french: word.french }, game.lessonTitle);
  }, [game.lessonTitle, index, word]);

  const check = useCallback(() => {
    if (!word || lockedRef.current || !typed.trim()) return;
    if (typedAnswerMatches(typed, word)) {
      lockedRef.current = true;
      triggerSuccessHaptic();
      setFeedback({ kind: 'right', text: 'Great job!' });
      setTimeout(() => {
        const next = index + 1;
        if (next >= words.length) {
          if (finishedRef.current) return;
          finishedRef.current = true;
          onFinished(Date.now() - startedAtRef.current, mistakes);
          return;
        }
        lockedRef.current = false;
        setIndex(next);
        setTyped('');
        setWrongTries(0);
        setLettersShown(0);
        setFeedback(null);
      }, NEXT_WORD_MS);
      return;
    }
    triggerWarningHaptic();
    shakeInput();
    noteMissed();
    setMistakes((count) => count + 1);
    setWrongTries((count) => count + 1);
    setFeedback(typedAnswerIsClose(typed, word)
      ? { kind: 'close', text: 'So close! Check the spelling.' }
      : { kind: 'wrong', text: 'Not this time. Try again.' });
  }, [index, mistakes, noteMissed, onFinished, shakeInput, typed, word, words.length]);

  const showLetter = useCallback(() => {
    if (!word || lockedRef.current || !canHint) return;
    const next = lettersShown + 1;
    setLettersShown(next);
    noteMissed();
    setMistakes((count) => count + 1);
    setTyped(answer.slice(0, next));
    setFeedback(null);
    inputRef.current?.focus();
  }, [answer, canHint, lettersShown, noteMissed, word]);

  if (!word) return null;

  const feedbackColour = feedback?.kind === 'right'
    ? colors.success
    : feedback?.kind === 'close' ? colors.warning : colors.danger;
  const borderColour = feedback ? feedbackColour : typed ? blue : colors.border;
  const checkColour = feedback ? feedbackColour : blue;
  const urgent = secondsLeft <= 60;

  return (
    <View style={styles.wrap}>
      <View style={[styles.progressTrack, { backgroundColor: colors.progressTrack }]}>
        <View style={[styles.progressFill, { backgroundColor: blue, width: `${(index / words.length) * 100}%` }]} />
      </View>

      <View style={styles.metricsRow}>
        <Text style={[styles.lessonTitle, { color: colors.secondaryText }]} numberOfLines={1}>{`Code ${game.roomCode} · ${game.lessonTitle}`}</Text>
        <View style={styles.metricsGroup}>
          <Metric label="Word" value={`${index + 1} / ${words.length}`} colour={blue} labelColour={colors.secondaryText} />
          <View style={[styles.metricDivider, { backgroundColor: colors.border }]} />
          <Metric label="Wrong" value={mistakes ? `${mistakes} · +${mistakes * 5}s` : '0'} colour={colors.text} labelColour={colors.secondaryText} />
          <View style={[styles.metricDivider, { backgroundColor: colors.border }]} />
          <Metric label="Left" value={formatCountdown(secondsLeft)} colour={urgent ? colors.danger : colors.text} labelColour={colors.secondaryText} />
        </View>
      </View>

      <Text style={[styles.taskLabel, { color: fresh.exerciseBlueLabel }]}>Translate to English</Text>

      <View style={styles.promptWrap}>
        <Text style={[styles.prompt, { color: colors.text }]} accessibilityRole="header">{word.french}</Text>
        {showAnswer ? (
          <View style={[styles.answerBadge, { backgroundColor: colors.warningSoft, borderColor: colors.warning }]}>
            <MaterialIcons name="lightbulb-outline" size={16} color={isDarkMode ? colors.warning : '#8a5a00'} />
            <Text style={[styles.answerBadgeText, { color: colors.text }]}>{answer}</Text>
          </View>
        ) : null}
      </View>

      <Animated.View style={[styles.inputWrap, { transform: [{ translateX: shake }] }]}>
        <TextInput
          ref={inputRef}
          value={typed}
          onChangeText={(value) => {
            setTyped(value);
            if (feedback && feedback.kind !== 'right') setFeedback(null);
          }}
          onSubmitEditing={check}
          placeholder="Type the English translation"
          placeholderTextColor={colors.secondaryText}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          returnKeyType="send"
          submitBehavior="submit"
          accessibilityLabel={`English for ${word.french}`}
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.card, borderColor: borderColour },
            !typed && styles.inputPlaceholder,
            Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
          ]}
        />
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={showLetter}
          disabled={!canHint}
          accessibilityRole="button"
          accessibilityLabel="Hint: show the next letter, adds 5 seconds"
          style={[
            styles.hintButton,
            { backgroundColor: colors.warningSoft, borderColor: colors.warning, opacity: canHint ? 1 : 0.5 },
          ]}
        >
          <MaterialIcons name="lightbulb-outline" size={18} color={isDarkMode ? colors.warning : '#8a5a00'} />
          {lettersShown > 0 ? (
            <Text style={[styles.hintCount, { color: isDarkMode ? colors.warning : '#8a5a00' }]}>{lettersShown}</Text>
          ) : null}
        </TouchableOpacity>
      </Animated.View>

      <Pressable
        onPress={check}
        disabled={!typed.trim()}
        accessibilityRole="button"
        accessibilityLabel="Check"
        style={({ pressed }) => [styles.checkButton, { backgroundColor: checkColour, opacity: typed.trim() ? 1 : 0.55 }, pressed && PRESSED_DIM]}
      >
        <MaterialIcons name="check" size={17} color="#FFFFFF" />
        <Text style={styles.checkText}>Check</Text>
      </Pressable>

      <Text style={[styles.feedback, { color: feedback ? feedbackColour : colors.secondaryText }]} accessibilityLiveRegion="polite">
        {feedback?.text ?? 'A wrong answer or a hint adds 5 seconds.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 8 },
  progressTrack: { width: '100%', height: 6, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  metricsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 12 },
  lessonTitle: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '800' },
  metricsGroup: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  metricCol: { alignItems: 'flex-end' },
  metricLabel: { fontSize: 9.5, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8 },
  metricValue: { fontSize: 19, fontWeight: '800', lineHeight: 22, marginTop: 1 },
  metricDivider: { width: 1, height: 26 },
  taskLabel: { fontSize: 12.5, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.7, marginTop: 24 },
  promptWrap: { alignItems: 'center', justifyContent: 'center', minHeight: 150, paddingTop: 18, gap: 10 },
  prompt: { fontSize: 38, lineHeight: 46, fontWeight: '900', textAlign: 'center' },
  answerBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 5 },
  answerBadgeText: { fontSize: 16, fontWeight: '800' },
  inputWrap: { width: '100%', position: 'relative', justifyContent: 'center', marginTop: 12 },
  input: {
    width: '100%',
    borderWidth: 2,
    borderRadius: 14,
    paddingHorizontal: 50,
    paddingVertical: 13,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '600',
  },
  inputPlaceholder: { fontStyle: 'italic', fontWeight: '500' },
  hintButton: {
    position: 'absolute',
    top: 8,
    bottom: 8,
    right: 8,
    minWidth: 38,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  hintCount: { fontSize: 13, fontWeight: '800' },
  checkButton: {
    minHeight: 52,
    marginTop: 10,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  checkText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  feedback: { fontSize: 14, fontWeight: '700', textAlign: 'center', marginTop: 12, minHeight: 20 },
});
