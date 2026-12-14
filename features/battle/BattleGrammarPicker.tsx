// The Grammar list, opened from Battle: tapping a lesson starts a Grammar battle on up to 10 of its questions
// (with room: the next game on that code, back on the Battle screen it was opened from).
import { useCallback } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../types/navigationTypes';
import type { GrammarLesson } from '../../types/lessonTypes';
import GrammarCategoryList from '../grammar/GrammarCategoryList';
import { notify } from '../lessons/admin/adminDialogs';
import { pickGrammarExercises } from './battleLogic';

export default function BattleGrammarPicker() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const room = useRoute<RouteProp<RootStackParamList, 'BattleGrammarPicker'>>().params?.room;

  const pick = useCallback((lesson: GrammarLesson) => {
    const exercises = pickGrammarExercises(Array.isArray(lesson?.exercises) ? lesson.exercises : [], lesson?.availableModes);
    if (exercises.length < 2) {
      notify('No questions here', 'This lesson has no questions to battle on. Pick another one.');
      return;
    }
    const start = { game: 'grammar' as const, lessonTitle: String(lesson?.title ?? 'Battle'), words: [], exercises, room };
    if (room) navigation.popTo('Battle', { start });
    else navigation.navigate('Battle', { start });
  }, [navigation, room]);

  return <GrammarCategoryList onSelectLesson={pick} pickForBattle />;
}
