import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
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
import { BATTLE_COLORS, ChunkyButton, CodeInput, PasteCodeButton, StartBattleChoices } from '../battle/BattleParts';
import { cleanBattleCode, isCompleteBattleCode, type BattleGameKind } from '../battle/battleLogic';
import { GUEST_BATTLES_OPEN } from './challengesAccess';

// Vocab Rush keeps the yellow of its old tile, with dark text on it (white on yellow is hard to read).
const RUSH = { fill: '#F5B841', edge: '#C98A12', ink: '#3D2A00', badge: '#7A5300' };

// Challenges: a Battle panel (join with a code, or start one on Matching, Writing or Grammar), then the games
// played alone. The column stays narrow on a computer so nothing stretches across the screen.
export default function PlayScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, isAndroidStatusBarEnabled } = useTheme();
  const { session } = useAccount();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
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
      <View style={styles.column}>
        <BackButton onPress={() => navigation.goBack()} />

        <View style={styles.heading}>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">Challenges</Text>
          <Text style={[styles.subtitle, { color: colors.secondaryText }]}>Race your class, or beat your own best.</Text>
        </View>

        <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.panelBand, { backgroundColor: BATTLE_COLORS.button }]}>
            <View style={styles.bandIcon}>
              <MaterialIcons name="groups" size={26} color="#FFFFFF" />
            </View>
            <View style={styles.bandCopy}>
              <Text style={styles.bandTitle} accessibilityRole="header">Battle</Text>
              <Text style={styles.bandLine}>Same questions for everyone, one try each.</Text>
            </View>
          </View>

          <View style={styles.panelBody}>
            {canJoin ? (
              <>
                <Text style={[styles.sectionLabel, { color: colors.secondaryText }]}>Got a code?</Text>
                <CodeInput value={code} onChange={(value) => setCode(cleanBattleCode(value))} onSubmit={join} />
                {code ? (
                  <ChunkyButton label="Join" icon="login" onPress={join} disabled={!codeReady} />
                ) : (
                  <PasteCodeButton
                    onCode={(pasted) => {
                      triggerSelectionHaptic();
                      navigation.navigate('Battle', { code: pasted, join: true });
                    }}
                  />
                )}
              </>
            ) : null}

            {session ? (
              <>
                <Text style={[styles.sectionLabel, styles.sectionGap, { color: colors.secondaryText }]}>Start a battle</Text>
                <StartBattleChoices
                  onPick={startBattle}
                  onPickTheme={() => {
                    triggerSelectionHaptic();
                    navigation.navigate('BattleThemePicker');
                  }}
                />
              </>
            ) : (
              <View style={[styles.signIn, canJoin && styles.sectionGap]}>
                <Text style={[styles.signInText, { color: colors.secondaryText }]}>
                  {canJoin ? 'Sign in to start your own battles.' : 'Sign in to race your classmates.'}
                </Text>
                <ChunkyButton label="Sign in" variant="secondary" icon="person" onPress={() => navigation.navigate('Account')} />
              </View>
            )}
          </View>
        </View>

        <Text style={[styles.sectionLabel, styles.soloLabel, { color: colors.secondaryText }]}>On your own</Text>
        <Pressable
          onPress={() => navigation.navigate('VocabRush')}
          disabled={!rushReady}
          accessibilityRole="button"
          accessibilityLabel={rushReady ? `Vocab Rush, up to ${rushXp} XP` : 'Vocab Rush'}
          accessibilityHint={rushReady ? 'Your learnt words, against the clock' : 'Learn a few words in Vocabulary first'}
          accessibilityState={{ disabled: !rushReady }}
          style={({ pressed }) => [
            styles.rush,
            {
              backgroundColor: RUSH.fill,
              boxShadow: pressed ? `0px 1px 0px ${RUSH.edge}` : `0px 4px 0px ${RUSH.edge}`,
              transform: [{ translateY: pressed && !reducedMotion ? 3 : 0 }],
              opacity: rushReady ? 1 : 0.7,
            },
          ]}
        >
          <View style={styles.rushIcon}>
            <MaterialIcons name={rushReady ? 'bolt' : 'lock'} size={28} color={RUSH.ink} />
          </View>
          <View style={styles.bandCopy}>
            <View style={styles.rushTitleRow}>
              <Text style={[styles.rushTitle, { color: RUSH.ink }]}>Vocab Rush</Text>
              {rushReady ? (
                <View style={[styles.xpBadge, { backgroundColor: RUSH.badge }]}>
                  <Text style={styles.xpText} numberOfLines={1}>{`up to ${rushXp > 999 ? '999+' : rushXp} XP`}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.rushLine, { color: RUSH.ink }]}>
              {rushReady ? 'Your learnt words, against the clock' : 'Learn a few words in Vocabulary first'}
            </Text>
          </View>
          {rushReady ? <MaterialIcons name="chevron-right" size={28} color={RUSH.ink} /> : null}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16 },
  heading: { marginTop: 4, marginBottom: 16 },
  title: { fontWeight: '900', fontSize: 34 },
  subtitle: { fontWeight: '600', fontSize: 16, lineHeight: 22, marginTop: 2 },
  panel: { borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  panelBand: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  bandIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bandCopy: { flex: 1, minWidth: 0 },
  bandTitle: { color: '#FFFFFF', fontWeight: '900', fontSize: 23, lineHeight: 28 },
  bandLine: { color: '#FFFFFF', fontWeight: '700', fontSize: 14, lineHeight: 19 },
  panelBody: { padding: 16, gap: 10 },
  sectionLabel: { fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8 },
  sectionGap: { marginTop: 10 },
  signIn: { gap: 10 },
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
