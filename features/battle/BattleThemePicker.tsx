import { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { RootStackParamList } from '../../types/navigationTypes';
import Text from '../shared/ThemedText';
import BackButton from '../shared/BackButton';
import { getTopSafeAreaInset } from '../shared/responsiveLayout';
import { triggerSelectionHaptic } from '../shared/haptics';
import { useTheme } from '../settings/ThemeContext';
import useReducedMotion from '../shared/useReducedMotion';
import { notify } from '../lessons/admin/adminDialogs';
import { useAccount } from '../account/AccountContext';
import { GUEST_BATTLES_OPEN } from '../play/challengesAccess';
import { battleCupTopics, type BattleCup } from './battleThemes';
import { BATTLE_CODE_LENGTH, isCompleteBattleCode } from './battleLogic';
import { useBattleCups } from './useBattleCups';
import {
  CodeBoxes,
  GroupCard,
  INK,
  SectionHeading,
  TournamentBanner,
  YELLOW,
  YellowButton,
  focusRing,
  outlined,
  pressed,
  type TournamentGroup,
} from './TournamentParts';

type SectionId = TournamentGroup['section'];
type Filter = 'all' | SectionId;

const SECTIONS: { id: SectionId; title: string; sticker: string; tilt: number }[] = [
  { id: 'years', title: 'School years', sticker: '#FFD43B', tilt: -3 },
  { id: 'classes', title: 'Classes & grammar', sticker: '#9EE0C0', tilt: 3 },
  { id: 'vocabulary', title: 'Vocabulary', sticker: '#FFB3C8', tilt: -3 },
];

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'years', label: 'School years' },
  { id: 'classes', label: 'Classes & grammar' },
  { id: 'vocabulary', label: 'Vocabulary' },
];

const DARK = INK;
const LIGHT = '#FFFFFF';

// [card colour, darker shade, text colour]
const LOOKS: Record<string, [string, string, string]> = {
  '6e': ['#EE9DAF', '#C9687F', DARK],
  '5e': ['#D1A8E6', '#A576BF', DARK],
  '4e': ['#A9A2FC', '#7C73E0', DARK],
  '3e': ['#80A8FB', '#557FD6', DARK],
  '3a': ['#6FAF8B', '#4C8A67', DARK],
  'euro option 3e': ['#80A8FB', '#557FD6', DARK],
  'irregular verbs': ['#90B4C6', '#678C9F', DARK],
  'classroom english': ['#FF8B5C', '#D2602F', DARK],
  basics: ['#0E806B', '#075847', LIGHT],
  people: ['#7A58E0', '#5537B0', LIGHT],
  'opinions & tastes': ['#E8A417', '#B57D05', DARK],
  'daily life': ['#1B72C2', '#114F8A', LIGHT],
  food: ['#CF3A6E', '#9C2450', LIGHT],
  'hobbies & culture': ['#1E8A50', '#136338', LIGHT],
  'travel & places': ['#F06292', '#C23A6A', DARK],
  'science & nature': ['#FF8B5C', '#D2602F', DARK],
  'history & society': ['#0E806B', '#075847', LIGHT],
  work: ['#E8A417', '#B57D05', DARK],
  'grammar english': ['#1B72C2', '#114F8A', LIGHT],
  essentials: ['#1E8A50', '#136338', LIGHT],
  developing: ['#1B72C2', '#114F8A', LIGHT],
  'growing strong': ['#7A58E0', '#5537B0', LIGHT],
};
const SPARE_LOOKS: [string, string, string][] = [
  ['#80A8FB', '#557FD6', DARK],
  ['#D1A8E6', '#A576BF', DARK],
  ['#6FAF8B', '#4C8A67', DARK],
  ['#E8A417', '#B57D05', DARK],
];

const ICONS: Record<string, TournamentGroup['icon']> = {
  'classroom english': 'school-outline',
  basics: 'numeric',
  people: 'account-group-outline',
  'opinions & tastes': 'chat-outline',
  'daily life': 'home-outline',
  food: 'food-outline',
  'hobbies & culture': 'gamepad-variant-outline',
  'travel & places': 'airplane',
  'science & nature': 'leaf',
  'history & society': 'bank-outline',
  work: 'briefcase-outline',
  'grammar english': 'book-open-variant',
};

const isSchoolYear = (name: string) => /^\d+e$/i.test(name.trim());
const isShortLabel = (name: string) => name.trim().length <= 3;

const toGroups = (cups: BattleCup[]): TournamentGroup[] => {
  const groups: TournamentGroup[] = [];
  let spare = 0;
  cups.forEach((cup) => {
    const key = `${cup.kind}:${cup.group}`;
    const existing = groups.find((group) => group.key === key);
    if (existing) {
      existing.cups.push(cup);
      return;
    }
    const id = cup.group.toLowerCase().trim();
    const section: SectionId = cup.kind === 'vocabulary' ? 'vocabulary' : cup.kind === 'year' && isSchoolYear(cup.group) ? 'years' : 'classes';
    const [color, shade, ink] = LOOKS[id] ?? SPARE_LOOKS[spare++ % SPARE_LOOKS.length];
    const taken = groups.some((group) => group.section === section && group.name === cup.group);
    groups.push({
      key,
      section,
      name: taken && cup.kind === 'grammar' ? `${cup.group} (grammar)` : cup.group,
      color,
      shade,
      ink,
      big: cup.kind === 'year' && isShortLabel(cup.group),
      icon: section === 'vocabulary' ? ICONS[id] ?? 'trophy-outline' : undefined,
      cups: [cup],
    });
  });
  return groups;
};

const matches = (group: TournamentGroup, query: string) =>
  !query ||
  group.name.toLowerCase().includes(query) ||
  group.cups.some((cup) => cup.races.some((race) => race.theme.title.toLowerCase().includes(query)));

const rowsOf = (groups: TournamentGroup[], openKey: string | null) => {
  const rows: { groups: TournamentGroup[]; full: boolean }[] = [];
  let current: TournamentGroup[] = [];
  const flush = () => {
    if (current.length) rows.push({ groups: current, full: false });
    current = [];
  };
  groups.forEach((group) => {
    if (group.key === openKey) {
      flush();
      rows.push({ groups: [group], full: true });
      return;
    }
    current.push(group);
    if (current.length === 2) flush();
  });
  flush();
  return rows;
};

const emptyCode = () => Array.from({ length: BATTLE_CODE_LENGTH }, () => '');

export default function BattleThemePicker() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const room = useRoute<RouteProp<RootStackParamList, 'BattleThemePicker'>>().params?.room;
  const insets = useSafeAreaInsets();
  const { colors, isDarkMode, isAndroidStatusBarEnabled } = useTheme();
  const { session } = useAccount();
  const reducedMotion = useReducedMotion();
  const { width } = useWindowDimensions();

  const phone = width < 720;
  const gutter = phone ? 16 : 32;
  const gap = phone ? 14 : 20;

  const cups = useBattleCups();
  const groups = useMemo(() => toGroups(cups), [cups]);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(() => (phone ? null : groups.find((group) => group.section === 'years')?.key ?? null));
  const [chars, setChars] = useState<string[]>(emptyCode);
  const code = chars.join('');
  const canJoin = !room && (!!session || GUEST_BATTLES_OPEN);
  const codeReady = isCompleteBattleCode(code);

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

  const join = (value = code) => {
    if (!isCompleteBattleCode(value)) return;
    triggerSelectionHaptic();
    navigation.navigate('Battle', { code: value, join: true });
    setChars(emptyCode());
  };

  const toggle = (key: string) => {
    triggerSelectionHaptic();
    setOpenKey((current) => (current === key ? null : key));
  };

  const needle = query.trim().toLowerCase();
  const sections = SECTIONS
    .filter((section) => filter === 'all' || filter === section.id)
    .map((section) => {
      const inSection = groups.filter((group) => group.section === section.id && matches(group, needle));
      return { ...section, groups: inSection, total: inSection.reduce((sum, group) => sum + group.cups.length, 0) };
    })
    .filter((section) => section.groups.length > 0);

  const searchField = (
    <View style={[styles.search, outlined(3), phone ? null : styles.searchWide]}>
      <MaterialCommunityIcons name="magnify" size={22} color={INK} />
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search tournaments"
        placeholderTextColor="#6B7385"
        accessibilityLabel="Search tournaments"
        autoFocus={phone}
        style={[styles.searchInput, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
      />
      {query ? (
        <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear the search" style={(state) => [styles.clear, focusRing(state)]}>
          <MaterialCommunityIcons name="close" size={20} color={INK} />
        </Pressable>
      ) : null}
    </View>
  );

  const boxWidth = phone ? Math.max(36, Math.min(44, Math.floor((width - 2 * gutter - 32 - 12 - 76) / BATTLE_CODE_LENGTH))) : undefined;
  const codeEntry = (boxColor: string) => (
    <View style={[styles.codeRow, phone ? styles.codeRowPhone : null]}>
      <CodeBoxes chars={chars} onChange={setChars} onComplete={join} phone={phone} boxColor={boxColor} boxWidth={boxWidth} />
      <YellowButton
        label="Join"
        onPress={() => join()}
        lift={4}
        reducedMotion={reducedMotion}
        disabled={!codeReady}
        style={{ height: phone ? 52 : 58, paddingHorizontal: phone ? 14 : 24 }}
        textSize={phone ? 16 : 18}
      />
    </View>
  );

  const barBackground = isDarkMode ? colors.card : '#FFFFFF';
  const codeBarHeight = canJoin && phone ? 84 + insets.bottom : 0;
  const line = room ? 'Everyone in the room plays the tournament you pick.' : 'Several games on one code. Most points wins!';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={{
          paddingTop: getTopSafeAreaInset(Platform.OS, insets.top, isAndroidStatusBarEnabled),
          paddingBottom: insets.bottom + 48 + codeBarHeight,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.column, { paddingHorizontal: gutter, gap: phone ? 18 : 24 }]}>
          <View style={styles.topBar}>
            <BackButton onPress={() => navigation.goBack()} style={styles.back} />
            {phone ? (
              <Pressable
                onPress={() => {
                  if (searchOpen) setQuery('');
                  setSearchOpen(!searchOpen);
                }}
                accessibilityRole="button"
                accessibilityLabel={searchOpen ? 'Close the search' : 'Search tournaments'}
                style={(state) => [styles.round, outlined(3), pressed(state, 3, reducedMotion), focusRing(state)]}
              >
                <MaterialCommunityIcons name={searchOpen ? 'close' : 'magnify'} size={24} color={INK} />
              </Pressable>
            ) : (
              searchField
            )}
          </View>
          {phone && searchOpen ? searchField : null}

          <TournamentBanner phone={phone} reducedMotion={reducedMotion} line={line} code={canJoin && !phone ? codeEntry('#FFFFFF') : undefined} />

          <ScrollView
            horizontal={phone}
            scrollEnabled={phone}
            showsHorizontalScrollIndicator={false}
            style={phone ? [styles.chipScroller, { marginHorizontal: -gutter }] : null}
            contentContainerStyle={[styles.chips, phone ? { flexWrap: 'nowrap', paddingHorizontal: gutter } : null]}
          >
            {FILTERS.map((item) => {
              const active = filter === item.id;
              const activeColor = isDarkMode ? YELLOW : INK;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setFilter(item.id);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  {...(Platform.OS === 'web' ? ({ 'aria-pressed': active } as object) : null)}
                  style={(state) => [styles.chip, outlined(3), active ? { backgroundColor: activeColor } : null, pressed(state, 3, reducedMotion), focusRing(state)]}
                >
                  <Text style={[styles.chipText, { color: active && !isDarkMode ? '#FFFFFF' : INK }]}>{item.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {sections.length === 0 ? (
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>Nothing found</Text>
              <Text style={[styles.emptyLine, { color: colors.secondaryText }]}>
                {needle ? `No tournament matches "${query.trim()}".` : 'No tournaments here yet.'}
              </Text>
            </View>
          ) : null}

          {sections.map((section) => {
            let cardIndex = 0;
            return (
              <View key={section.id} style={[styles.section, { gap: phone ? 14 : 18 }]}>
                <SectionHeading title={section.title} count={section.total} tilt={section.tilt} color={section.sticker} textColor={colors.text} phone={phone} />
                {rowsOf(section.groups, openKey).map((row) => (
                  <View key={row.groups[0].key} style={[styles.row, { gap }]}>
                    {row.groups.map((group) => (
                      <GroupCard
                        key={group.key}
                        group={group}
                        index={cardIndex++}
                        open={openKey === group.key}
                        phone={phone}
                        reducedMotion={reducedMotion}
                        onToggle={() => toggle(group.key)}
                        onPlay={playCup}
                      />
                    ))}
                    {!row.full && row.groups.length === 1 ? <View style={styles.spacer} /> : null}
                  </View>
                ))}
              </View>
            );
          })}
        </View>
      </ScrollView>

      {canJoin && phone ? (
        <View style={[styles.codeBar, { backgroundColor: barBackground, paddingBottom: 12 + insets.bottom }]}>
          <Text style={[styles.barLabel, { color: colors.secondaryText }]}>GOT A CODE?</Text>
          {codeEntry(isDarkMode ? '#FFFFFF' : colors.background)}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { width: '100%', maxWidth: 1080, alignSelf: 'center' },
  back: { marginLeft: -12 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, minHeight: 52 },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 14, backgroundColor: '#FFFFFF', paddingHorizontal: 14 },
  searchWide: { width: 320 },
  searchInput: { flex: 1, minWidth: 0, height: '100%', fontSize: 16, fontWeight: '700', color: INK },
  clear: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  codeRowPhone: { flexWrap: 'nowrap' },
  chipScroller: { flexGrow: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingBottom: 4 },
  chip: { minHeight: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  chipText: { fontWeight: '900', fontSize: 15 },
  section: { marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  spacer: { flex: 1 },
  empty: { alignItems: 'center', paddingVertical: 40, gap: 6 },
  emptyTitle: { fontWeight: '900', fontSize: 22 },
  emptyLine: { fontWeight: '700', fontSize: 15 },
  codeBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 6,
    borderTopWidth: 2,
    borderTopColor: INK,
    alignItems: 'center',
  },
  barLabel: { fontWeight: '900', fontSize: 12, letterSpacing: 1.2 },
});
