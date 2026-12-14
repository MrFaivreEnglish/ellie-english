import type { NavigatorScreenParams } from '@react-navigation/native';
import type { ImageSourcePropType } from 'react-native';
import type { GrammarLesson, VocabularyLesson } from './lessonTypes';
import type { WeekResults } from '../features/leaderboard/weekResultsLogic';
import type { BattleTopic } from '../features/battle/battleLogic';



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
  // The Vocabulary list, where tapping a topic starts a Matching or Writing battle on it.
  BattleTopicPicker: { pickForBattle: true; game?: 'matching' | 'writing'; room?: string };
  // The Grammar list, where tapping a lesson starts a Grammar battle on it.
  BattleGrammarPicker: { room?: string } | undefined;
  BattleThemePicker: { room?: string } | undefined;
  OpenSourceLicenses: undefined;
  VocabRush: undefined;
  // start: a battle on this topic (from a lesson or a picker); otherwise the screen asks for a code (code: filled
  // in; join: and joins it straight away, for a signed-in player).
  Battle: { start?: BattleTopic; series?: BattleTopic[]; cup?: { title: string; races: number }; code?: string; join?: boolean } | undefined;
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
