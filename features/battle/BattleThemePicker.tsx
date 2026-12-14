import { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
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
import { BATTLE_COLORS, ChunkyButton, GameDot } from './BattleParts';
import { BATTLE_GAME_INFO } from './battleLogic';
import {
  battleCupTopics,
  cupsFrom,
  grammarSubgroupThemes,
  vocabularyTopicThemes,
  wordListThemes,
  yearThemes,
  type BattleCup,
  type BattleThemeGrammarLesson,
} from './battleThemes';

const bundledChapterLinks = normalizeChapterLinkOverrides(require('../../content/lessons/customChapterLinks.json'));

const KIND_LABEL: Record<BattleCup['kind'], string> = { year: 'School years', vocabulary: 'Vocabulary', grammar: 'Grammar' };
const KIND_ORDER: BattleCup['kind'][] = ['year', 'vocabulary', 'grammar'];

const PODIUM = [
  { place: 2, points: 12, height: 74, fill: '#C9D0DC', ink: '#3A4152' },
  { place: 1, points: 15, height: 104, fill: '#FFD43B', ink: '#4A3500' },
  { place: 3, points: 10, height: 56, fill: '#E59A63', ink: '#4A2306' },
];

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
const isLight = (color: string) => {
  const hex = color.slice(1, 7);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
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

    const wordLists = grammarCatalog.categories.flatMap((stage: { subcategories: { title: string; lessons: BattleThemeGrammarLesson[] }[] }) =>
      stage.subcategories.flatMap((subgroup) => {
        const themes = wordListThemes(subgroup.title, subgroup.lessons);
        return themes.length >= 2 ? cupsFrom('grammar', subgroup.title, themes, { icon: '📓', color: '#E8A317' }) : [];
      })
    );

    return [...years, ...vocabulary, ...grammar, ...wordLists];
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
  const [openGroup, setOpenGroup] = useState<string | null>(null);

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

  const groups = useMemo(() => {
    const list: { key: string; kind: BattleCup['kind']; name: string; cups: BattleCup[] }[] = [];
    KIND_ORDER.forEach((kind) => {
      cups.filter((cup) => cup.kind === kind).forEach((cup) => {
        const key = `${kind}:${cup.group}`;
        const existing = list.find((group) => group.key === key);
        if (existing) existing.cups.push(cup);
        else list.push({ key, kind, name: cup.group, cups: [cup] });
      });
    });
    return list;
  }, [cups]);

  const renderCup = (cup: BattleCup) => {
    const open = openId === cup.id;
    const topics = cup.races.map((race) => race.theme.title).join(' · ');
    return (
      <View
        key={cup.id}
        style={[
          styles.cup,
          {
            backgroundColor: colors.card,
            borderColor: open ? BATTLE_COLORS.fill : colors.border,
            boxShadow: `0px 4px 0px ${open ? BATTLE_COLORS.fill : colors.border}`,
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
          accessibilityLabel={`${cup.title}, ${cup.races.length} games: ${topics}`}
          style={({ pressed }) => [styles.cupHeader, { transform: [{ scale: pressed && !reducedMotion ? 0.98 : 1 }] }]}
        >
          <View style={[styles.numberTile, { backgroundColor: BATTLE_COLORS.button, boxShadow: `0px 4px 0px ${BATTLE_COLORS.edge}` }]}>
            <Text style={styles.numberText}>{cup.number}</Text>
          </View>
          <View style={styles.cupCopy}>
            <Text style={[styles.cupTitle, { color: colors.text }]} numberOfLines={1}>{topics}</Text>
            <View style={styles.dots}>
              {cup.races.map((race, index) => <GameDot key={index} game={race.game} />)}
            </View>
          </View>
          <MaterialIcons name={open ? 'expand-more' : 'chevron-right'} size={30} color={colors.secondaryText} />
        </Pressable>
        {open ? (
          <View style={styles.track}>
            {cup.races.map((race, index) => (
              <View key={`${race.theme.id}-${index}`} style={styles.stop}>
                <GameDot game={race.game} size={26} />
                <Text style={[styles.stopTitle, { color: colors.text }]} numberOfLines={1}>{race.theme.title}</Text>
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
        <View style={[styles.banner, { backgroundColor: BATTLE_COLORS.button }]}>
          <View style={styles.bannerBubble} />
          <Text style={styles.bannerTitle} accessibilityRole="header">Tournaments</Text>
          <Text style={styles.bannerLine}>Several games on one code. Most points wins!</Text>
          <View style={styles.podium} accessible accessibilityLabel="Each game: 1st 15 points, 2nd 12, 3rd 10">
            {PODIUM.map((step) => (
              <View key={step.place} style={styles.podiumColumn}>
                {step.place === 1 ? <MaterialCommunityIcons name="crown" size={34} color="#FFD43B" /> : null}
                <Text style={styles.podiumPoints}>{step.points}</Text>
                <View style={[styles.podiumBlock, { height: step.height, backgroundColor: step.fill }]}>
                  <Text style={[styles.podiumPlace, { color: step.ink, fontSize: step.place === 1 ? 40 : 32 }]}>{step.place}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
        {KIND_ORDER.map((kind) => {
          const inKind = groups.filter((group) => group.kind === kind);
          if (!inKind.length) return null;
          const open = inKind.find((group) => group.key === openGroup);
          return (
            <View key={kind} style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">{KIND_LABEL[kind]}</Text>
              <View style={styles.groupGrid}>
                {inKind.map((group) => {
                  const fill = (group.cups[0].color ?? BATTLE_COLORS.button).slice(0, 7);
                  const ink = isLight(fill) ? '#1E2235' : '#FFFFFF';
                  const selected = group.key === openGroup;
                  return (
                    <Pressable
                      key={group.key}
                      onPress={() => {
                        triggerSelectionHaptic();
                        setOpenGroup(selected ? null : group.key);
                        setOpenId(null);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: selected }}
                      accessibilityLabel={`${group.name}, ${group.cups.length} tournament${group.cups.length > 1 ? 's' : ''}`}
                      style={({ pressed }) => [
                        styles.groupCard,
                        kind === 'year' ? styles.yearCard : null,
                        {
                          backgroundColor: fill,
                          borderColor: selected ? colors.text : 'transparent',
                          boxShadow: `0px ${pressed ? 1 : 4}px 0px rgba(0,0,0,0.25)`,
                          transform: [{ translateY: pressed && !reducedMotion ? 3 : 0 }],
                        },
                      ]}
                    >
                      {kind === 'year' ? (
                        <Text style={[styles.yearName, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{group.name}</Text>
                      ) : (
                        <View style={styles.groupHead}>
                          <Text style={styles.groupEmoji}>{group.cups[0].icon ?? '🏆'}</Text>
                          <Text style={[styles.groupName, { color: ink }]} numberOfLines={2}>{group.name}</Text>
                        </View>
                      )}
                      <View style={styles.groupFoot}>
                        <Text style={[styles.groupCount, { color: ink }]}>{`${group.cups.length} tournament${group.cups.length > 1 ? 's' : ''}`}</Text>
                        <MaterialIcons name={selected ? 'expand-less' : 'expand-more'} size={22} color={ink} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              {open ? (
                <View style={styles.cupList}>
                  <View style={styles.sectionHeader}>
                    <Text style={[styles.listTitle, { color: colors.text }]}>{KIND_LABEL[kind] === 'School years' ? 'School year' : KIND_LABEL[kind]}</Text>
                    <View style={[styles.namePill, { backgroundColor: isDarkMode ? '#F1F3F8' : '#1E2235' }]}>
                      <Text style={[styles.namePillText, { color: isDarkMode ? '#1E2235' : '#FFFFFF' }]} numberOfLines={1}>{open.name}</Text>
                    </View>
                  </View>
                  {open.cups.map(renderCup)}
                </View>
              ) : null}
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
  banner: { borderRadius: 26, paddingTop: 22, paddingHorizontal: 22, marginTop: 8, overflow: 'hidden' },
  bannerBubble: { position: 'absolute', width: 140, height: 140, borderRadius: 70, left: -30, bottom: -70, backgroundColor: 'rgba(255,255,255,0.1)' },
  bannerTitle: { fontSize: 32, fontWeight: '900', color: '#FFFFFF' },
  bannerLine: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', marginTop: 2 },
  podium: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 8, marginTop: 18 },
  podiumColumn: { flex: 1, maxWidth: 110, alignItems: 'center' },
  podiumPoints: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', marginBottom: 6 },
  podiumBlock: { alignSelf: 'stretch', borderTopLeftRadius: 16, borderTopRightRadius: 16, alignItems: 'center', justifyContent: 'center' },
  podiumPlace: { fontWeight: '900' },
  section: { gap: 12, marginTop: 24 },
  groupGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  groupCard: { flexGrow: 1, flexBasis: '30%', minHeight: 92, borderRadius: 20, borderWidth: 3, padding: 12, justifyContent: 'space-between', gap: 6 },
  yearCard: { flexBasis: '45%', minHeight: 110 },
  yearName: { fontSize: 44, fontWeight: '900', lineHeight: 50 },
  groupHead: { gap: 4 },
  groupEmoji: { fontSize: 24 },
  groupName: { fontSize: 15, fontWeight: '900', lineHeight: 19 },
  groupFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  groupCount: { fontSize: 12, fontWeight: '800', opacity: 0.9 },
  cupList: { gap: 12, marginTop: 6 },
  listTitle: { fontSize: 18, fontWeight: '900' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionTitle: { fontSize: 22, fontWeight: '900' },
  namePill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, flexShrink: 1 },
  namePillText: { fontSize: 15, fontWeight: '900' },
  cup: { borderWidth: 2, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 14, marginBottom: 4 },
  cupHeader: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 },
  numberTile: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  numberText: { color: '#FFFFFF', fontSize: 26, fontWeight: '900' },
  cupCopy: { flex: 1, minWidth: 0, gap: 8 },
  cupTitle: { fontSize: 18, fontWeight: '900' },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  detail: { fontSize: 13, fontWeight: '700' },
  track: { paddingTop: 14, gap: 10 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stopTitle: { flex: 1, fontSize: 16, fontWeight: '800' },
  fullWidth: { alignSelf: 'stretch', marginTop: 4 },
});
