import { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import type { RootStackParamList } from '../../types/navigationTypes';
import Text from '../shared/ThemedText';
import BackButton from '../shared/BackButton';
import { getTopSafeAreaInset } from '../shared/responsiveLayout';
import { triggerSelectionHaptic } from '../shared/haptics';
import { useTheme } from '../settings/ThemeContext';
import useReducedMotion from '../shared/useReducedMotion';
import { notify } from '../lessons/admin/adminDialogs';
import { useBuiltInEdits } from '../lessons/useBuiltInEdits';
import { applyChapterEdits, applyVocabularyEdits, editedVocabularyLessons } from '../lessons/builtInEdits';
import { mergeCustomChapters } from '../lessons/chapterContent';
import { combineChapters, promotedChapters } from '../lessons/promotedChapters';
import { makeChapterLinkOverrideId, normalizeChapterLinkOverrides } from '../lessons/chapterLinkStorage';
import { useGrammarCatalog } from '../grammar/useGrammarCatalog';
import { lessonCategories as chapterCategories } from '../../content/lessons/chapterData';
import { resolveChapterAppLink } from '../../content/lessons/appLessonRegistry';
import { vocabularyCategories, vocabularyLessons as bundledVocabularyLessons } from '../../content/lessons/vocabularyRegistry';
import type { ChapterAppLinkDefinition } from '../../content/lessons/lessonTypes';
import { BATTLE_COLORS, BATTLE_GAME_LOOK, ChunkyButton } from './BattleParts';
import { BATTLE_GAME_INFO } from './battleLogic';
import {
  battleCupTopics,
  cupsFrom,
  grammarSubgroupThemes,
  vocabularyTopicThemes,
  yearThemes,
  type BattleCup,
  type BattleThemeGrammarLesson,
} from './battleThemes';

const bundledChapterLinks = normalizeChapterLinkOverrides(require('../../content/lessons/customChapterLinks.json'));

const SECTIONS: { kind: BattleCup['kind']; title: string; emoji: string; line: string }[] = [
  { kind: 'year', title: 'School years', emoji: '🎓', line: 'The lessons of the year, chapter by chapter' },
  { kind: 'vocabulary', title: 'Vocabulary', emoji: '📚', line: 'A topic per game' },
  { kind: 'grammar', title: 'Grammar', emoji: '✏️', line: 'A grammar point per game' },
];

const GAME_LOOK = BATTLE_GAME_LOOK;

const GROUP_EMOJI: Record<string, string> = {
  'classroom english': '🏫',
  basics: '🔢',
  people: '🧑‍🤝‍🧑',
  'opinions & tastes': '💬',
  'daily life': '🏠',
  food: '🍔',
  'hobbies & culture': '🎮',
  'travel & places': '✈️',
  'science & nature': '🌿',
  'history & society': '📜',
  work: '💼',
};
const VOCABULARY_COLORS = ['#FF8A5B', '#14A38B', '#8B6CF0', '#E8A317', '#1C7ED6', '#E0457B', '#2FB36A', '#F06292'];
const GRAMMAR_COLORS = ['#2FB36A', '#1C7ED6', '#8B6CF0'];
const MEDALS = [
  { place: '1st', points: 15, fill: '#F2B544' },
  { place: '2nd', points: 12, fill: '#A9B6C8' },
  { place: '3rd', points: 10, fill: '#D98E5A' },
];

const solid = (color: string) => color.slice(0, 7);
const tint = (color: string, alpha: string) => `${solid(color)}${alpha}`;
const isLight = (color: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(solid(color).slice(i, i + 2), 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.62;
};
const leadingEmoji = (title: string) => /^\p{Extended_Pictographic}/u.test(title) ? [...title][0] : undefined;

type YearLink = Parameters<typeof yearThemes>[1][number];

function useBattleCups(): BattleCup[] {
  const { edits } = useBuiltInEdits();
  const grammarCatalog = useGrammarCatalog();

  return useMemo(() => {
    const linkOptions = {
      vocabularyLessons: editedVocabularyLessons(bundledVocabularyLessons, edits.vocabulary),
      grammarLessons: grammarCatalog.lessons,
    };
    const linkOverrides = new Map(bundledChapterLinks.map((link) => [link.id, link] as const));
    const years = mergeCustomChapters(applyChapterEdits(chapterCategories, edits.chapters), combineChapters(promotedChapters, []))
      .flatMap((year) => {
        const seen = new Set<unknown>();
        const links: YearLink[] = [];
        year.lessons.forEach((chapter) => {
          const override = linkOverrides.get(makeChapterLinkOverrideId(year.title, chapter.title))?.appLink;
          const definitions: ChapterAppLinkDefinition[] = [
            ...(chapter.appLinks ?? []),
            ...(chapter.liveAppLink ? [chapter.liveAppLink] : []),
            ...(override ? [{ label: chapter.title, ...override } as ChapterAppLinkDefinition] : []),
          ];
          definitions.forEach((definition) => {
            if (definition.target !== 'vocabulary' && definition.target !== 'grammar') return;
            const resolved = resolveChapterAppLink(definition, linkOptions);
            if (!resolved || seen.has(resolved.lesson)) return;
            seen.add(resolved.lesson);
            links.push(resolved.target === 'grammar'
              ? { target: 'grammar', lesson: resolved.lesson as BattleThemeGrammarLesson }
              : { target: 'vocabulary', lesson: resolved.lesson });
          });
        });
        return cupsFrom('year', year.title, yearThemes(year.title, links), { icon: year.icon, color: year.color });
      });

    const vocabulary = applyVocabularyEdits(vocabularyCategories, edits.vocabulary).flatMap((group: { title: string; lessons: unknown[] }, index: number) =>
      cupsFrom('vocabulary', group.title, vocabularyTopicThemes([group]), {
        icon: GROUP_EMOJI[group.title.toLowerCase()] ?? '🏆',
        color: VOCABULARY_COLORS[index % VOCABULARY_COLORS.length],
      })
    );

    const grammar = grammarCatalog.categories.flatMap((stage: { title: string; subcategories: { title: string; lessons: BattleThemeGrammarLesson[] }[] }, index: number) =>
      cupsFrom('grammar', stage.title.replace(/^[^\p{L}\p{N}]+/u, '').trim() || stage.title, grammarSubgroupThemes([stage]), {
        icon: leadingEmoji(stage.title) ?? '✏️',
        color: GRAMMAR_COLORS[index % GRAMMAR_COLORS.length],
      })
    );

    return [...years, ...vocabulary, ...grammar];
  }, [edits.chapters, edits.vocabulary, grammarCatalog.categories, grammarCatalog.lessons]);
}

export default function BattleThemePicker() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const room = useRoute<RouteProp<RootStackParamList, 'BattleThemePicker'>>().params?.room;
  const insets = useSafeAreaInsets();
  const { colors, isDarkMode, isAndroidStatusBarEnabled } = useTheme();
  const reducedMotion = useReducedMotion();
  const cups = useBattleCups();
  const [openId, setOpenId] = useState<string | null>(null);

  const playCup = useCallback((cup: BattleCup) => {
    triggerSelectionHaptic();
    const [first, ...rest] = battleCupTopics(cup);
    if (!first) {
      notify('Nothing to play here', 'This tournament has nothing to play. Pick another one.');
      return;
    }
    const params = { start: room ? { ...first, room } : first, series: rest, cup: { title: cup.title, races: rest.length + 1 } };
    if (room) navigation.popTo('Battle', params);
    else navigation.navigate('Battle', params);
  }, [navigation, room]);

  const renderGameChip = (game: BattleCup['races'][number]['game'], key: string | number, withName = false) => {
    const ink = isDarkMode ? GAME_LOOK[game].dark : GAME_LOOK[game].light;
    return (
      <View key={key} style={[styles.chip, { backgroundColor: tint(ink, isDarkMode ? '33' : '1F') }]}>
        <MaterialIcons name={GAME_LOOK[game].icon} size={14} color={ink} />
        {withName ? <Text style={[styles.chipText, { color: ink }]}>{BATTLE_GAME_INFO[game].name}</Text> : null}
      </View>
    );
  };

  const renderCup = (cup: BattleCup) => {
    const open = openId === cup.id;
    const color = solid(cup.color ?? BATTLE_COLORS.fill);
    return (
      <View
        key={cup.id}
        style={[
          styles.cup,
          {
            backgroundColor: isDarkMode ? colors.card : tint(color, '14'),
            borderColor: open ? color : tint(color, '55'),
            boxShadow: `0px 4px 0px ${tint(color, open ? 'AA' : '55')}`,
          },
        ]}
      >
        <Pressable
          onPress={() => {
            triggerSelectionHaptic();
            setOpenId(open ? null : cup.id);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${cup.title}, ${cup.races.length} games`}
          style={({ pressed }) => [styles.cupHeader, { transform: [{ scale: pressed && !reducedMotion ? 0.98 : 1 }] }]}
        >
          <View style={[styles.emojiTile, { backgroundColor: color, boxShadow: `0px 3px 0px ${tint(color, 'AA')}` }]}>
            <Text style={styles.emoji}>{cup.icon ?? '🏆'}</Text>
          </View>
          <View style={styles.cupCopy}>
            <Text style={[styles.cupTitle, { color: colors.text }]} numberOfLines={1}>{cup.title}</Text>
            <View style={styles.chips}>
              {cup.races.map((race, index) => renderGameChip(race.game, index))}
              <Text style={[styles.detail, { color: colors.secondaryText }]}>{`${cup.races.length} games`}</Text>
            </View>
          </View>
          <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={28} color={color} />
        </Pressable>
        {open ? (
          <View style={styles.track}>
            {cup.races.map((race, index) => (
              <View key={`${race.theme.id}-${index}`} style={styles.stop}>
                <View style={styles.stopRail}>
                  <View style={[styles.stopDot, { backgroundColor: color }]}>
                    <Text style={[styles.stopNumber, { color: isLight(color) ? '#2A1F2D' : '#FFFFFF' }]}>{index + 1}</Text>
                  </View>
                  {index < cup.races.length - 1 ? <View style={[styles.rail, { backgroundColor: tint(color, '66') }]} /> : null}
                </View>
                <View style={styles.stopCopy}>
                  <Text style={[styles.stopTitle, { color: colors.text }]} numberOfLines={1}>{race.theme.title}</Text>
                  {renderGameChip(race.game, 'chip', true)}
                </View>
              </View>
            ))}
            <ChunkyButton label="Play this tournament" icon="play-arrow" onPress={() => playCup(cup)} style={styles.fullWidth} />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{
        paddingTop: getTopSafeAreaInset(Platform.OS, insets.top, isAndroidStatusBarEnabled),
        paddingBottom: insets.bottom + 40,
      }}
    >
      <View style={styles.wrap}>
        <BackButton onPress={() => navigation.goBack()} />
        <View style={[styles.banner, { backgroundColor: BATTLE_COLORS.button, boxShadow: `0px 5px 0px ${BATTLE_COLORS.edge}` }]}>
          <Text style={styles.bannerTrophy}>🏆</Text>
          <Text style={styles.bannerTitle} accessibilityRole="header">Tournaments</Text>
          <Text style={styles.bannerLine}>Several games in a row on one code. Most points wins!</Text>
          <View style={styles.medals}>
            {MEDALS.map((medal) => (
              <View key={medal.place} style={[styles.medal, { backgroundColor: medal.fill }]}>
                <Text style={styles.medalPlace}>{medal.place}</Text>
                <Text style={styles.medalPoints}>{`${medal.points} pts`}</Text>
              </View>
            ))}
          </View>
        </View>
        {SECTIONS.map((section) => {
          const inSection = cups.filter((cup) => cup.kind === section.kind);
          if (!inSection.length) return null;
          return (
            <View key={section.kind} style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionEmoji}>{section.emoji}</Text>
                <View style={styles.cupCopy}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>{section.title}</Text>
                  <Text style={[styles.detail, { color: colors.secondaryText }]}>{section.line}</Text>
                </View>
              </View>
              {inSection.map(renderCup)}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  wrap: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 16 },
  banner: { borderRadius: 24, padding: 18, marginTop: 8, marginBottom: 6, alignItems: 'center', gap: 4 },
  bannerTrophy: { fontSize: 44 },
  bannerTitle: { fontSize: 30, fontWeight: '900', color: '#FFFFFF' },
  bannerLine: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
  medals: { flexDirection: 'row', gap: 8, marginTop: 10 },
  medal: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, alignItems: 'center', boxShadow: '0px 3px 0px rgba(0,0,0,0.18)' },
  medalPlace: { fontSize: 13, fontWeight: '900', color: '#3A2A00' },
  medalPoints: { fontSize: 15, fontWeight: '900', color: '#3A2A00' },
  section: { gap: 12, marginTop: 20 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionEmoji: { fontSize: 28 },
  sectionTitle: { fontSize: 22, fontWeight: '900' },
  cup: { borderWidth: 2, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 12, marginBottom: 2 },
  cupHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  emojiTile: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 28 },
  cupCopy: { flex: 1, minWidth: 0, gap: 4 },
  cupTitle: { fontSize: 19, fontWeight: '900' },
  chips: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3 },
  chipText: { fontSize: 12, fontWeight: '900' },
  detail: { fontSize: 13, fontWeight: '700' },
  track: { paddingTop: 12, paddingBottom: 2 },
  stop: { flexDirection: 'row', gap: 12 },
  stopRail: { alignItems: 'center', width: 30 },
  stopDot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  stopNumber: { fontSize: 15, fontWeight: '900' },
  rail: { width: 4, flex: 1, minHeight: 14, borderRadius: 2, marginVertical: 2 },
  stopCopy: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 14, minHeight: 30 },
  stopTitle: { flex: 1, fontSize: 16, fontWeight: '800' },
  fullWidth: { alignSelf: 'stretch', marginTop: 4 },
});
