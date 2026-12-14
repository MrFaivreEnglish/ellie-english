// A Grammar battle: the lesson questions the creator's phone picked, in the same order for everyone, each played
// by the screen the Grammar lessons use for it (multiple choice, fill in, reorder, translate), under the same
// header as a Grammar lesson (progress dots, the blue instruction, a badge on the right, the big question). A wrong answer is
// a mistake (+5 s) and the player tries again until right. No XP and nothing saved: battles only race.
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type View as ViewType } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Text from '../shared/ThemedText';
import { FRESH_COLORS } from '../shared/freshDirection';
import { getGrammarGameColors, withColorAlpha } from '../shared/uiPrimitives';
import { triggerSuccessHaptic, triggerWarningHaptic } from '../shared/haptics';
import { useTheme } from '../settings/ThemeContext';
import GrammarQuizExercise from '../grammar/grammarExercises/GrammarQuizExercise';
import GrammarFillExercise from '../grammar/grammarExercises/GrammarFillExercise';
import GrammarReorderExercise from '../grammar/grammarExercises/GrammarReorderExercise';
import GrammarTranslateExercise from '../grammar/grammarExercises/GrammarTranslateExercise';
import { useSecondsLeft } from './BattleParts';
import { battleExerciseMode, formatCountdown, type BattleGame } from './battleLogic';

// How long a right answer shows before the next question, and a wrong one before trying again.
const NEXT_QUESTION_MS = 700;
const TRY_AGAIN_MS = 1000;

// The same words as the Grammar lessons' header.
const INSTRUCTIONS = {
  quiz: 'Choose the right word',
  fill: 'Fill in the blank',
  reorder: 'Reorder the words',
  translate: 'Translate the sentence',
} as const;

// A badge on the right of the header, like "Correct 3/10" in a lesson.
function HeaderBadge({ icon, label, accent, text, isDarkMode }: {
  icon: React.ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  accent: string;
  text: string;
  isDarkMode: boolean;
}) {
  return (
    <View style={[styles.badge, { backgroundColor: withColorAlpha(accent, isDarkMode ? 0.26 : 0.14), borderColor: accent }]}>
      <MaterialIcons name={icon} size={15} color={accent} />
      <Text style={[styles.badgeText, { color: text }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const noop = () => {};

export default function BattleGrammarGame({ game, onFinished }: { game: BattleGame; onFinished: (timeMs: number, mistakes: number) => void }) {
  const { colors, isDarkMode } = useTheme();
  const { width, height } = useWindowDimensions();
  const grammarGame = getGrammarGameColors(colors, isDarkMode);
  const secondsLeft = useSecondsLeft(game.finishBy, game.clockOffsetMs);
  const exercises = game.exercises;
  const startedAtRef = useRef(Date.now());
  const optionsContainerRef = useRef<ViewType>(null);
  const firstOptionRef = useRef<ViewType>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const finishedRef = useRef(false);
  const mistakesRef = useRef(0);

  const [index, setIndex] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [incorrectAnswer, setIncorrectAnswer] = useState('');

  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms));
  };

  const exercise = exercises[index];
  const mode = exercise ? battleExerciseMode(exercise) : 'quiz';

  const goOn = useCallback(() => {
    const next = index + 1;
    if (next >= exercises.length) {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onFinished(Date.now() - startedAtRef.current, mistakesRef.current);
      return;
    }
    setIndex(next);
    setUserAnswer('');
    setIncorrectAnswer('');
  }, [exercises.length, index, onFinished]);

  const markWrong = useCallback((marker: string, clearAnswer: boolean) => {
    triggerWarningHaptic();
    mistakesRef.current += 1;
    setMistakes(mistakesRef.current);
    setIncorrectAnswer(marker);
    later(() => {
      setIncorrectAnswer('');
      if (clearAnswer) setUserAnswer('');
    }, TRY_AGAIN_MS);
  }, []);

  const markRight = useCallback((answer: string) => {
    triggerSuccessHaptic();
    setUserAnswer(answer);
    later(goOn, NEXT_QUESTION_MS);
  }, [goOn]);

  // Multiple choice and true/false: checked here, as in the Grammar lessons.
  const answerChoice = useCallback((option: string) => {
    if (!exercise || userAnswer !== '' || incorrectAnswer !== '') return;
    const right = typeof exercise.answer === 'boolean' ? (option === 'True') === exercise.answer : option === exercise.answer;
    if (right) {
      markRight(option);
    } else {
      setUserAnswer(option);
      markWrong(option, true);
    }
  }, [exercise, incorrectAnswer, markRight, markWrong, userAnswer]);

  // The other screens check the answer themselves.
  const onCorrect = useCallback(async (answer: string) => markRight(answer), [markRight]);
  const onIncorrect = useCallback((marker: string) => markWrong(marker, false), [markWrong]);

  if (!exercise) return null;

  const prompt = mode === 'translate' ? exercise.prompt ?? exercise.question : mode === 'reorder' ? '' : exercise.question;
  const availableHeight = Math.max(320, height - 330);
  const shared = {
    exercise,
    colors,
    isDarkMode,
    userAnswer,
    incorrectAnswer,
    optionsContainerRef,
    firstOptionRef,
    onOptionsLayout: noop,
    onFirstOptionLayout: noop,
  };

  const filledDots = Math.max(1, Math.round(((index + 1) / Math.max(1, exercises.length)) * 10));
  const urgent = secondsLeft <= 60;

  return (
    <View style={styles.wrap}>
      <View style={styles.progressRow}>
        <View style={styles.dotsRow}>
          {Array.from({ length: 10 }).map((_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: i < filledDots ? grammarGame.progressFill : grammarGame.progressTrack }]} />
          ))}
        </View>
        <Text style={[styles.progressText, { color: grammarGame.progressLabelText }]}>{`${index + 1}/${exercises.length}`}</Text>
      </View>

      <View style={styles.headerRow}>
        <Text style={[styles.lessonTitle, { color: colors.secondaryText }]} numberOfLines={1}>{`Code ${game.roomCode} · ${game.lessonTitle}`}</Text>
        <View style={styles.badges}>
          <HeaderBadge
            icon="close"
            label={mistakes ? `${mistakes} wrong · +${mistakes * 5}s` : 'No mistake'}
            accent={mistakes ? colors.danger : grammarGame.progressFill}
            text={grammarGame.progressLabelText}
            isDarkMode={isDarkMode}
          />
          <HeaderBadge
            icon="timer"
            label={formatCountdown(secondsLeft)}
            accent={urgent ? colors.danger : grammarGame.progressFill}
            text={urgent ? colors.danger : grammarGame.progressLabelText}
            isDarkMode={isDarkMode}
          />
        </View>
      </View>

      <Text style={[styles.modeLabel, { color: isDarkMode ? grammarGame.progressFill : FRESH_COLORS.exerciseBlueLabel }]}>
        {INSTRUCTIONS[mode]}
      </Text>
      {prompt ? (
        <Text style={[styles.question, { color: colors.text, fontSize: width < 380 ? 26 : 29, lineHeight: width < 380 ? 31 : 34.8 }]} accessibilityRole="header">
          {prompt}
        </Text>
      ) : null}

      <View key={index} style={styles.exercise}>
        {mode === 'fill' ? (
          <GrammarFillExercise {...shared} practiceSheetReady layoutHeight={availableHeight} onCorrect={onCorrect} onIncorrect={onIncorrect} />
        ) : mode === 'reorder' ? (
          <GrammarReorderExercise
            {...shared}
            compact={width < 380}
            layoutHeight={availableHeight}
            availableHeight={availableHeight}
            onCorrect={onCorrect}
            onIncorrect={onIncorrect}
          />
        ) : mode === 'translate' ? (
          <GrammarTranslateExercise
            {...shared}
            layoutHeight={availableHeight}
            availableHeight={availableHeight}
            onCorrect={onCorrect}
            onIncorrect={onIncorrect}
          />
        ) : (
          <GrammarQuizExercise
            {...shared}
            isGameMode={false}
            isDesktopWeb={false}
            webLessonScale={1}
            optionHeight={56}
            optionGap={10}
            onAnswerPress={answerChoice}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 8 },
  progressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9, marginTop: 4, marginBottom: 6 },
  dotsRow: { flex: 1, flexDirection: 'row', gap: 4 },
  dot: { flex: 1, height: 6, borderRadius: 3 },
  progressText: { flexShrink: 0, fontWeight: '800', fontSize: 12.5 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  lessonTitle: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '800' },
  badges: { flexDirection: 'row', gap: 6 },
  badge: { minHeight: 29, borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 5 },
  badgeText: { fontSize: 12, fontWeight: '800', flexShrink: 1 },
  modeLabel: { fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 18 },
  question: { fontWeight: '800', letterSpacing: -0.27, textAlign: 'center', marginTop: 28 },
  exercise: { marginTop: 22 },
});
