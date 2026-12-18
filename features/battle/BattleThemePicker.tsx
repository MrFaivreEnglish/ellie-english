import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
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
import { PILL_ON_PASTEL, PRESSED_SHRINK, TEXT_ON_PASTEL } from '../shared/uiPrimitives';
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
  { place: 2, points: 12, height: 40, fill: '#C9D0DC', ink: '#3A4152' },
  { place: 1, points: 15, height: 54, fill: '#FFD43B', ink: '#4A3500' },
  { place: 3, points: 10, height: 30, fill: '#E59A63', ink: '#4A2306' },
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
const luminance = (color: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const inkOn = (fill: string) => (1.05 / (luminance(fill) + 0.05) >= 3 ? '#FFFFFF' : '#1E2235');

type CupGroup = { key: string; kind: BattleCup['kind']; name: string; cups: BattleCup[] };
const groupLook = (group: CupGroup) => {
  const fill = (group.cups[0].color ?? BATTLE_COLORS.button).slice(0, 7);
  return { fill, ink: inkOn(fill) };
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

function Reveal({ children, reducedMotion }: { children: ReactNode; reducedMotion: boolean }) {
  const progress = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reducedMotion) return;
    Animated.timing(progress, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [progress, reducedMotion]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] });
  return <Animated.View style={{ opacity: progress, transform: [{ translateY }] }}>{children}</Animated.View>;
}

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;

export default function BattleThemePicker() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const room = useRoute<RouteProp<RootStackParamList, 'BattleThemePicker'>>().params?.room;
  const insets = useSafeAreaInsets();
  const { colors, isAndroidStatusBarEnabled } = useTheme();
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
    const list: CupGroup[] = [];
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

  const toggleGroup = (group: CupGroup) => {
    triggerSelectionHaptic();
    const closing = group.key === openGroup;
    setOpenGroup(closing ? null : group.key);
    setOpenId(!closing && group.cups.length === 1 ? group.cups[0].id : null);
  };

  const renderCup = (cup: BattleCup, look: { fill: string; ink: string }) => {
    const open = openId === cup.id;
    const topics = cup.races.map((race) => race.theme.title).join(' · ');
    return (
      <View
        key={cup.id}
        style={[
          styles.cup,
          {
            backgroundColor: colors.card,
            borderColor: open ? look.fill : colors.border,
            boxShadow: `0px 3px 0px ${open ? look.fill : colors.border}`,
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
          accessibilityLabel={`${cup.title}, ${plural(cup.races.length, 'game')}: ${topics}`}
          style={({ pressed }) => [styles.cupHeader, pressed && !reducedMotion ? PRESSED_SHRINK : null]}
        >
          <View style={[styles.numberTile, { backgroundColor: look.fill }]}>
            <Text style={[styles.numberText, { color: look.ink }, look.ink === '#FFFFFF' ? TEXT_ON_PASTEL : null]}>{cup.number}</Text>
          </View>
          <View style={styles.cupCopy}>
            <Text style={[styles.cupTitle, { color: colors.text }]} numberOfLines={open ? undefined : 2}>{topics}</Text>
            <View style={styles.dots}>
              {cup.races.map((race, index) => <GameDot key={index} game={race.game} size={22} />)}
              <Text style={[styles.detail, { color: colors.secondaryText }]}>{plural(cup.races.length, 'game')}</Text>
            </View>
          </View>
          <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={28} color={colors.secondaryText} />
        </Pressable>
        {open ? (
          <Reveal reducedMotion={reducedMotion}>
            <View style={[styles.track, { borderTopColor: colors.border }]}>
              {cup.races.map((race, index) => (
                <View key={`${race.theme.id}-${index}`} style={styles.stop}>
                  <Text style={[styles.stopNumber, { color: colors.secondaryText }]}>{index + 1}</Text>
                  <GameDot game={race.game} size={28} />
                  <View style={styles.stopCopy}>
                    <Text style={[styles.stopTitle, { color: colors.text }]} numberOfLines={2}>{race.theme.title}</Text>
                    <Text style={[styles.detail, { color: colors.secondaryText }]}>{BATTLE_GAME_INFO[race.game].name}</Text>
                  </View>
                </View>
              ))}
              <ChunkyButton
                label="Play this tournament"
                icon="play-arrow"
                onPress={() => playCup(cup)}
                style={styles.fullWidth}
              />
            </View>
          </Reveal>
        ) : null}
      </View>
    );
  };

  const renderGroup = (group: CupGroup) => {
    const look = groupLook(group);
    const selected = group.key === openGroup;
    const count = plural(group.cups.length, 'tournament');
    const shadow = look.ink === '#FFFFFF' ? TEXT_ON_PASTEL : null;
    const bigName = group.kind === 'year' && group.name.length <= 3;
    return (
      <Pressable
        key={group.key}
        onPress={() => toggleGroup(group)}
        accessibilityRole="button"
        accessibilityState={{ expanded: selected }}
        accessibilityLabel={`${group.name}, ${count}`}
        style={({ pressed }) => [
          styles.groupCard,
          {
            backgroundColor: look.fill,
            borderColor: selected ? colors.text : 'transparent',
            boxShadow: `0px ${pressed ? 1 : 4}px 0px rgba(0,0,0,0.25)`,
            transform: [{ translateY: pressed && !reducedMotion ? 3 : 0 }],
          },
        ]}
      >
        {bigName ? (
          <Text style={[styles.yearName, { color: look.ink }, shadow]} numberOfLines={1}>{group.name}</Text>
        ) : (
          <View style={styles.groupHead}>
            {group.kind === 'year' ? null : <Text style={styles.groupEmoji}>{group.cups[0].icon ?? '🏆'}</Text>}
            <Text style={[styles.groupName, group.kind === 'year' && styles.groupNameLarge, { color: look.ink }, shadow]} numberOfLines={2}>{group.name}</Text>
          </View>
        )}
        <View style={styles.groupFoot}>
          <View style={[styles.countPill, PILL_ON_PASTEL]}>
            <Text style={[styles.groupCount, { color: look.ink }]} numberOfLines={1}>{count}</Text>
          </View>
          <MaterialIcons name={selected ? 'expand-less' : 'expand-more'} size={24} color={look.ink} />
        </View>
      </Pressable>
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
          <View style={styles.bannerRow}>
            <Text style={[styles.bannerLine, styles.bannerCopy]}>Several games on one code. Most points wins!</Text>
            <View style={styles.podium} accessible accessibilityLabel="Each game: 1st 15 points, 2nd 12, 3rd 10">
              {PODIUM.map((step) => (
                <View key={step.place} style={styles.podiumColumn}>
                  {step.place === 1 ? <MaterialCommunityIcons name="crown" size={22} color="#FFD43B" /> : null}
                  <Text style={styles.podiumPoints}>{step.points}</Text>
                  <View style={[styles.podiumBlock, { height: step.height, backgroundColor: step.fill }]}>
                    <Text style={[styles.podiumPlace, { color: step.ink }]}>{step.place}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        </View>
        {room ? (
          <Text style={[styles.roomLine, { color: colors.secondaryText }]}>Everyone in the room plays the tournament you pick.</Text>
        ) : null}
        {KIND_ORDER.map((kind) => {
          const inKind = groups.filter((group) => group.kind === kind);
          if (!inKind.length) return null;
          const rows: CupGroup[][] = [];
          for (let i = 0; i < inKind.length; i += 2) rows.push(inKind.slice(i, i + 2));
          return (
            <View key={kind} style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">{KIND_LABEL[kind]}</Text>
              {rows.map((row) => {
                const open = row.find((group) => group.key === openGroup);
                return (
                  <View key={row[0].key} style={styles.rowBlock}>
                    <View style={styles.groupRow}>
                      {row.map(renderGroup)}
                      {row.length === 1 ? <View style={styles.groupSpacer} /> : null}
                    </View>
                    {open ? (
                      <Reveal key={open.key} reducedMotion={reducedMotion}>
                        <View style={styles.cupList}>{open.cups.map((cup) => renderCup(cup, groupLook(open)))}</View>
                      </Reveal>
                    ) : null}
                  </View>
                );
              })}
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
  banner: { borderRadius: 24, paddingTop: 18, paddingLeft: 20, paddingRight: 16, marginTop: 8, overflow: 'hidden' },
  bannerBubble: { position: 'absolute', width: 140, height: 140, borderRadius: 70, left: -30, bottom: -70, backgroundColor: 'rgba(255,255,255,0.1)' },
  bannerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 4 },
  bannerCopy: { flex: 1, alignSelf: 'center', paddingBottom: 12 },
  bannerTitle: { fontSize: 28, fontWeight: '900', color: '#FFFFFF' },
  bannerLine: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', lineHeight: 19 },
  podium: { width: 132, flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  podiumColumn: { flex: 1, alignItems: 'center' },
  podiumPoints: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', marginBottom: 3 },
  podiumBlock: { alignSelf: 'stretch', borderTopLeftRadius: 10, borderTopRightRadius: 10, alignItems: 'center', justifyContent: 'center' },
  podiumPlace: { fontWeight: '900', fontSize: 20 },
  roomLine: { fontSize: 14, fontWeight: '700', marginTop: 14, textAlign: 'center' },
  section: { gap: 10, marginTop: 24 },
  sectionTitle: { fontSize: 22, fontWeight: '900', marginBottom: 2 },
  rowBlock: { gap: 10 },
  groupRow: { flexDirection: 'row', gap: 10 },
  groupSpacer: { flex: 1, paddingHorizontal: 12, borderWidth: 3, borderColor: 'transparent' },
  groupCard: { flex: 1, minHeight: 112, borderRadius: 20, borderWidth: 3, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 10, justifyContent: 'space-between', gap: 8 },
  yearName: { fontSize: 40, fontWeight: '900', lineHeight: 46 },
  groupHead: { gap: 2 },
  groupEmoji: { fontSize: 24, lineHeight: 30 },
  groupName: { fontSize: 16, fontWeight: '900', lineHeight: 20 },
  groupNameLarge: { fontSize: 20, lineHeight: 24 },
  groupFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  countPill: { flexShrink: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  groupCount: { fontSize: 12, fontWeight: '900' },
  cupList: { gap: 10, paddingBottom: 4 },
  cup: { borderWidth: 2, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 12 },
  cupHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  numberTile: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: 22, fontWeight: '900' },
  cupCopy: { flex: 1, minWidth: 0, gap: 6 },
  cupTitle: { fontSize: 16, fontWeight: '900', lineHeight: 21 },
  dots: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  detail: { fontSize: 13, fontWeight: '700' },
  track: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, gap: 10 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stopNumber: { width: 16, textAlign: 'center', fontSize: 14, fontWeight: '900' },
  stopCopy: { flex: 1, minWidth: 0 },
  stopTitle: { fontSize: 15, fontWeight: '800', lineHeight: 19 },
  fullWidth: { alignSelf: 'stretch', marginTop: 4 },
});
