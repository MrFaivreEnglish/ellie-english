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
import { BATTLE_COLORS, ChunkyButton, useBattleInk } from './BattleParts';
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

const SECTIONS: { kind: BattleCup['kind']; title: string; line: string }[] = [
  { kind: 'year', title: 'School years', line: 'The lessons of the year, chapter by chapter' },
  { kind: 'vocabulary', title: 'Vocabulary', line: 'A topic per game' },
  { kind: 'grammar', title: 'Grammar', line: 'A grammar point per game' },
];

const GAME_ICONS = { matching: 'extension', writing: 'keyboard', grammar: 'spellcheck' } as const;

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
        return cupsFrom('year', year.title, yearThemes(year.title, links));
      });

    const vocabulary = applyVocabularyEdits(vocabularyCategories, edits.vocabulary).flatMap((group: { title: string; lessons: unknown[] }) =>
      cupsFrom('vocabulary', group.title, vocabularyTopicThemes([group]))
    );

    const grammar = grammarCatalog.categories.flatMap((stage: { title: string; subcategories: { title: string; lessons: BattleThemeGrammarLesson[] }[] }) =>
      cupsFrom('grammar', stage.title.replace(/^[^\p{L}\p{N}]+/u, '').trim() || stage.title, grammarSubgroupThemes([stage]))
    );

    return [...years, ...vocabulary, ...grammar];
  }, [edits.chapters, edits.vocabulary, grammarCatalog.categories, grammarCatalog.lessons]);
}

export default function BattleThemePicker() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const room = useRoute<RouteProp<RootStackParamList, 'BattleThemePicker'>>().params?.room;
  const insets = useSafeAreaInsets();
  const { colors, isAndroidStatusBarEnabled } = useTheme();
  const { ink, soft } = useBattleInk();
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

  const renderCup = (cup: BattleCup) => {
    const open = openId === cup.id;
    return (
      <View key={cup.id} style={[styles.cup, { backgroundColor: colors.card, borderColor: open ? BATTLE_COLORS.fill : colors.border }]}>
        <Pressable
          onPress={() => {
            triggerSelectionHaptic();
            setOpenId(open ? null : cup.id);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${cup.title}, ${cup.races.length} games`}
          style={styles.cupHeader}
        >
          <View style={[styles.trophy, { backgroundColor: soft }]}>
            <MaterialIcons name="emoji-events" size={22} color={ink} />
          </View>
          <View style={styles.cupCopy}>
            <Text style={[styles.cupTitle, { color: colors.text }]} numberOfLines={1}>{cup.title}</Text>
            <Text style={[styles.detail, { color: colors.secondaryText }]} numberOfLines={1}>
              {`${cup.races.length} games · ${cup.races.map((race) => race.theme.title).join(', ')}`}
            </Text>
          </View>
          <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={26} color={colors.secondaryText} />
        </Pressable>
        {open ? (
          <View style={styles.races}>
            {cup.races.map((race, index) => (
              <View key={`${race.theme.id}-${index}`} style={styles.race}>
                <Text style={[styles.raceNumber, { color: ink }]}>{index + 1}</Text>
                <Text style={[styles.raceTitle, { color: colors.text }]} numberOfLines={1}>{race.theme.title}</Text>
                <MaterialIcons name={GAME_ICONS[race.game]} size={16} color={colors.secondaryText} />
                <Text style={[styles.detail, { color: colors.secondaryText }]}>{BATTLE_GAME_INFO[race.game].name}</Text>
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
        <View style={styles.titleRow}>
          <View style={[styles.titleBadge, { backgroundColor: BATTLE_COLORS.fill, boxShadow: `0px 3px 0px ${BATTLE_COLORS.edge}` }]}>
            <MaterialIcons name="emoji-events" size={22} color="#FFFFFF" />
          </View>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">Tournaments</Text>
        </View>
        <View style={[styles.intro, { backgroundColor: soft }]}>
          <Text style={[styles.introText, { color: ink }]}>
            Games one after another on the same code. Each game gives points: 15 for 1st, 12, 10, then 9 to 1. Most points wins.
          </Text>
        </View>
        {SECTIONS.map((section) => {
          const inSection = cups.filter((cup) => cup.kind === section.kind);
          if (!inSection.length) return null;
          return (
            <View key={section.kind} style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>{section.title}</Text>
              <Text style={[styles.detail, { color: colors.secondaryText }]}>{section.line}</Text>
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, marginBottom: 12 },
  titleBadge: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 30, fontWeight: '900' },
  intro: { borderRadius: 16, padding: 14, marginBottom: 8 },
  introText: { fontSize: 15, lineHeight: 21, fontWeight: '700' },
  section: { gap: 8, marginTop: 14 },
  sectionTitle: { fontSize: 22, fontWeight: '900' },
  cup: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 10 },
  cupHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  trophy: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cupCopy: { flex: 1, minWidth: 0 },
  cupTitle: { fontSize: 17, fontWeight: '900' },
  detail: { fontSize: 13, fontWeight: '600' },
  races: { gap: 8, paddingTop: 8, paddingBottom: 4 },
  race: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  raceNumber: { width: 18, fontSize: 15, fontWeight: '900', textAlign: 'center' },
  raceTitle: { flex: 1, fontSize: 15, fontWeight: '800' },
  fullWidth: { alignSelf: 'stretch', marginTop: 4 },
});
