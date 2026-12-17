import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../types/navigationTypes';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import BackButton from '../shared/BackButton';
import { useTheme } from '../settings/ThemeContext';
import { useAccount } from '../account/AccountContext';
import { getTopSafeAreaInset } from '../shared/responsiveLayout';
import { triggerSelectionHaptic } from '../shared/haptics';
import useReducedMotion from '../shared/useReducedMotion';
import { getKnownVocabularyWords, MAX_VOCAB_RUSH_WORDS } from '../vocabulary/knownWords';
import { MAX_XP_PER_PAIR } from '../vocabulary/vocabRush/VocabRushGame';
import { BattleBanner, ChunkyButton, CodeEntryCard, StartBattleChoices } from '../battle/BattleParts';
import { cleanBattleCode, isCompleteBattleCode, type BattleGameKind } from '../battle/battleLogic';
import { GUEST_BATTLES_OPEN } from './challengesAccess';

// Vocab Rush keeps the yellow of its old tile, with dark text on it (white on yellow is hard to read).
const RUSH = { fill: '#F5B841', edge: '#C98A12', ink: '#3D2A00', badge: '#7A5300' };

export default function PlayScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, isAndroidStatusBarEnabled } = useTheme();
  const { session } = useAccount();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 960;
  const topContentInset = getTopSafeAreaInset(Platform.OS, insets.top, isAndroidStatusBarEnabled);

  const [code, setCode] = React.useState('');
  const [rushWordCount, setRushWordCount] = React.useState<number | null>(null);

  // Reload on focus: words learnt elsewhere change what Vocab Rush can offer.
  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      getKnownVocabularyWords(MAX_VOCAB_RUSH_WORDS)
        .then((words) => {
          if (active) setRushWordCount(words.length);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [])
  );

  const rushXp = Math.min(rushWordCount ?? 0, MAX_VOCAB_RUSH_WORDS) * MAX_XP_PER_PAIR;
  const rushReady = (rushWordCount ?? 0) > 0;
  const rushInk = rushReady ? RUSH.ink : colors.secondaryText;
  const rushEdge = rushReady ? RUSH.edge : colors.border;
  const canJoin = !!session || GUEST_BATTLES_OPEN;
  const codeReady = isCompleteBattleCode(code);

  const join = () => {
    if (!codeReady) return;
    triggerSelectionHaptic();
    navigation.navigate('Battle', { code, join: true });
    setCode('');
  };

  const startBattle = (game: BattleGameKind) => {
    triggerSelectionHaptic();
    if (game === 'grammar') navigation.navigate('BattleGrammarPicker');
    else navigation.navigate('BattleTopicPicker', { pickForBattle: true, game });
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingTop: topContentInset, paddingBottom: insets.bottom + 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.column, wide && styles.columnWide]}>
        <BackButton onPress={() => navigation.goBack()} style={styles.back} />

        <View style={styles.heading}>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">Challenges</Text>
          <Text style={[styles.subtitle, { color: colors.secondaryText }]}>Race your class, or beat your own best.</Text>
        </View>

        <View style={wide ? styles.wideRow : null}>
          <View style={wide ? styles.battleColumn : null}>
            <BattleBanner title="Battle!" line="Same questions for everyone. One try each." compact />
            {canJoin ? (
              <CodeEntryCard
                value={code}
                onChange={(value) => setCode(cleanBattleCode(value))}
                onSubmit={join}
                onPasted={(pasted) => {
                  triggerSelectionHaptic();
                  navigation.navigate('Battle', { code: pasted, join: true });
                }}
              />
            ) : null}

            {session ? (
              <>
                <Text style={[styles.groupTitle, { color: colors.text }]} accessibilityRole="header">Start a battle</Text>
                <StartBattleChoices
                  onPick={startBattle}
                  onPickTheme={() => {
                    triggerSelectionHaptic();
                    navigation.navigate('BattleThemePicker');
                  }}
                />
              </>
            ) : (
              <View style={[styles.signIn, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.signInText, { color: colors.secondaryText }]}>
                  {canJoin ? 'Sign in to start your own battles.' : 'Sign in to race your classmates.'}
                </Text>
                <ChunkyButton label="Sign in" variant="secondary" icon="person" onPress={() => navigation.navigate('Account')} />
              </View>
            )}

          </View>
          <View style={wide ? styles.soloColumn : null}>
            <Text style={[styles.groupTitle, !wide && styles.soloLabel, { color: colors.text }]} accessibilityRole="header">On your own</Text>
            <Pressable
              onPress={() => (rushReady ? navigation.navigate('VocabRush') : navigation.navigate('MainTabs', { screen: 'Vocabulary' }))}
              accessibilityRole="button"
              accessibilityLabel={rushReady ? `Vocab Rush, up to ${rushXp} XP` : 'Vocab Rush'}
              accessibilityHint={rushReady ? 'Your learnt words, against the clock' : 'Learn a few words in Vocabulary first. Opens Vocabulary'}
              style={({ pressed }) => [
                styles.rush,
                {
                  backgroundColor: rushReady ? RUSH.fill : colors.card,
                  boxShadow: pressed ? `0px 1px 0px ${rushEdge}` : `0px 4px 0px ${rushEdge}`,
                  transform: [{ translateY: pressed && !reducedMotion ? 3 : 0 }],
                },
                !rushReady && { borderWidth: 2, borderColor: colors.border },
              ]}
            >
              <View style={[styles.rushIcon, !rushReady && { backgroundColor: colors.surface }]}>
                <MaterialIcons name={rushReady ? 'bolt' : 'lock'} size={28} color={rushInk} />
              </View>
              <View style={styles.bandCopy}>
                <View style={styles.rushTitleRow}>
                  <Text style={[styles.rushTitle, { color: rushReady ? RUSH.ink : colors.text }]}>Vocab Rush</Text>
                  {rushReady ? (
                    <View style={[styles.xpBadge, { backgroundColor: RUSH.badge }]}>
                      <Text style={styles.xpText} numberOfLines={1}>{`up to ${rushXp > 999 ? '999+' : rushXp} XP`}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.rushLine, { color: rushInk }]}>
                  {rushReady ? 'Your learnt words, against the clock' : 'Learn a few words in Vocabulary first'}
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={28} color={rushInk} />
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16 },
  columnWide: { maxWidth: 1180 },
  // In line with the Back button of the other screens, which sit outside a padded column.
  back: { marginLeft: -12 },
  wideRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 28 },
  battleColumn: { flex: 3, minWidth: 0 },
  soloColumn: { flex: 2, minWidth: 0 },
  heading: { marginTop: 4, marginBottom: 16 },
  title: { fontWeight: '900', fontSize: 34 },
  subtitle: { fontWeight: '600', fontSize: 16, lineHeight: 22, marginTop: 2 },
  bandCopy: { flex: 1, minWidth: 0 },
  signIn: { gap: 10, borderWidth: 2, borderRadius: 22, padding: 18 },
  groupTitle: { fontSize: 20, fontWeight: '900', marginBottom: 12 },
  signInText: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  soloLabel: { marginTop: 24, marginBottom: 10 },
  rush: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, paddingVertical: 16, paddingHorizontal: 16, marginBottom: 4 },
  rushIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rushTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  rushTitle: { fontWeight: '900', fontSize: 21, lineHeight: 26 },
  rushLine: { fontWeight: '700', fontSize: 14, lineHeight: 19, marginTop: 2 },
  xpBadge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 },
  xpText: { color: '#FFFFFF', fontWeight: '900', fontSize: 12, letterSpacing: 0.3 },
});
