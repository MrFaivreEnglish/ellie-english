import type { NavigatorScreenParams } from '@react-navigation/native';
import type { ImageSourcePropType } from 'react-native';
import type { GrammarLesson, VocabularyLesson } from './lessonTypes';
import type { WeekResults } from '../features/leaderboard/weekResultsLogic';



export type RootStackParamList = {
  Splash: undefined;
  Home: undefined;
  Account: { openAvatarPicker?: boolean } | undefined;
  MyWords: undefined;
  // focusTitle: moves screen-reader focus to the title, when arriving from Week results.
  Leaderboard: { focusTitle?: boolean } | undefined;
  // replay: the final state straight away, no animation ("See results" on the leaderboard).
  WeekResults: { results: WeekResults; replay?: boolean; from?: 'home' | 'leaderboard' };
  Search: undefined;
  FullImageModal: { source?: ImageSourcePropType; uri?: string; creditLabel?: string; showCredit?: boolean };
  MainTabs: NavigatorScreenParams<TabParamList> | undefined;
  AdminLessonPreview: undefined;
  Play: undefined;
  Legal: undefined;
  // The Vocabulary list, where tapping a topic starts a battle on it.
  BattleTopicPicker: { pickForBattle: true };
  OpenSourceLicenses: undefined;
  VocabRush: undefined;
  // start: a battle on these words (from a lesson); otherwise the screen asks for a code (code: filled in).
  Battle: { start?: { lessonTitle: string; words: { english: string; french: string }[] }; code?: string } | undefined;
};



export type TabParamList = {
  Grammar: { lesson?: GrammarLesson; backLabel?: string; backTarget?: string; openKey?: number } | undefined;
  Vocabulary: NavigatorScreenParams<VocabularyStackParamList> | undefined;
  Lessons: undefined;
  Settings: undefined;
};



export type VocabularyStackParamList = {
  VocabularyList: undefined;
  VocabularyLesson: {
    lesson: VocabularyLesson;
    backLabel?: string;
    backTarget?: string;
    initialMode?: string;
  };
};



declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
