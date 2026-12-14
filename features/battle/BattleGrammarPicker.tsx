// The Grammar list, opened from Battle: tapping a lesson starts a Grammar battle on up to 10 of its questions.
// The irregular verbs are word lists, not questions: they ask Matching or Writing first.
import { useCallback, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../types/navigationTypes';
import type { GrammarLesson } from '../../types/lessonTypes';
import Text from '../shared/ThemedText';
import { useTheme } from '../settings/ThemeContext';
import GrammarCategoryList from '../grammar/GrammarCategoryList';
import { notify } from '../lessons/admin/adminDialogs';
import { getLessonWords } from '../vocabulary/knownWords';
import { ChunkyButton } from './BattleParts';
import { battleWordsFrom, pickGrammarExercises, pickWritingWords, type BattleTopic } from './battleLogic';

export default function BattleGrammarPicker() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const room = useRoute<RouteProp<RootStackParamList, 'BattleGrammarPicker'>>().params?.room;
  const { colors } = useTheme();
  const [wordLesson, setWordLesson] = useState<GrammarLesson | null>(null);

  const go = useCallback((start: BattleTopic) => {
    if (room) navigation.popTo('Battle', { start });
    else navigation.navigate('Battle', { start });
  }, [navigation, room]);

  const pick = useCallback((lesson: GrammarLesson) => {
    if (lesson?.practiceType === 'vocabulary') {
      if (battleWordsFrom(getLessonWords(lesson)).length < 2) {
        notify('No words here', 'This lesson has no words to battle on. Pick another one.');
        return;
      }
      setWordLesson(lesson);
      return;
    }
    const exercises = pickGrammarExercises(Array.isArray(lesson?.exercises) ? lesson.exercises : [], lesson?.availableModes);
    if (exercises.length < 2) {
      notify('No questions here', 'This lesson has no questions to battle on. Pick another one.');
      return;
    }
    go({ game: 'grammar', lessonTitle: String(lesson?.title ?? 'Battle'), words: [], exercises, room });
  }, [go, room]);

  const startWords = (game: 'matching' | 'writing') => {
    const lesson = wordLesson;
    setWordLesson(null);
    if (!lesson) return;
    const allWords = battleWordsFrom(getLessonWords(lesson));
    const words = game === 'writing' ? pickWritingWords(allWords) : allWords;
    go({ game, lessonTitle: String(lesson.title ?? 'Battle'), words, room });
  };

  return (
    <>
      <GrammarCategoryList onSelectLesson={pick} pickForBattle />
      <Modal visible={!!wordLesson} transparent animationType="fade" onRequestClose={() => setWordLesson(null)}>
        <Pressable style={styles.backdrop} onPress={() => setWordLesson(null)} accessibilityLabel="Close">
          <Pressable style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{wordLesson?.title ?? ''}</Text>
            <Text style={[styles.body, { color: colors.secondaryText }]}>Which game?</Text>
            <View style={styles.buttons}>
              <ChunkyButton label="Matching" icon="extension" onPress={() => startWords('matching')} />
              <ChunkyButton label="Writing" icon="keyboard" onPress={() => startWords('writing')} />
              <ChunkyButton label="Cancel" variant="secondary" onPress={() => setWordLesson(null)} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  sheet: { width: '100%', maxWidth: 420, borderRadius: 22, borderWidth: 1, padding: 20, gap: 10 },
  title: { fontSize: 20, fontWeight: '900' },
  body: { fontSize: 15 },
  buttons: { gap: 10, marginTop: 4 },
});
