// The Grammar list, opened from Battle: tapping a lesson starts a Grammar battle on up to 10 of its questions.
import { useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../types/navigationTypes';
import type { GrammarLesson } from '../../types/lessonTypes';
import GrammarCategoryList from '../grammar/GrammarCategoryList';
import { notify } from '../lessons/admin/adminDialogs';
import { pickGrammarExercises } from './battleLogic';

export default function BattleGrammarPicker() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const pick = useCallback((lesson: GrammarLesson) => {
    const exercises = pickGrammarExercises(Array.isArray(lesson?.exercises) ? lesson.exercises : [], lesson?.availableModes);
    if (exercises.length < 2) {
      notify('No questions here', 'This lesson has no questions to battle on. Pick another one.');
      return;
    }
    navigation.navigate('Battle', {
      start: { game: 'grammar', lessonTitle: String(lesson?.title ?? 'Battle'), words: [], exercises },
    });
  }, [navigation]);

  return <GrammarCategoryList onSelectLesson={pick} pickForBattle />;
}
