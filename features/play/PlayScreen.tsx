import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { RootStackParamList } from '../../types/navigationTypes';
import Text from '../shared/ThemedText';
import BackButton from '../shared/BackButton';
import { useTheme } from '../settings/ThemeContext';
import { useAccount } from '../account/AccountContext';
import { getTopSafeAreaInset } from '../shared/responsiveLayout';
import { triggerSelectionHaptic } from '../shared/haptics';
import { readClipboardText } from '../shared/clipboard';
import useReducedMotion from '../shared/useReducedMotion';
import { getKnownVocabularyWords, MAX_VOCAB_RUSH_WORDS } from '../vocabulary/knownWords';
import { MAX_XP_PER_PAIR } from '../vocabulary/vocabRush/VocabRushGame';
import { BATTLE_CODE_LENGTH, cleanBattleCode, isCompleteBattleCode, type BattleGameKind } from '../battle/battleLogic';
import {
  BannerBadge,
  CodeBoxes,
  INK,
  PlayCard,
  SectionHeading,
  TournamentBanner,
  YellowButton,
  focusRing,
  outlined,
  pressed,
} from '../battle/TournamentParts';
import { GUEST_BATTLES_OPEN } from './challengesAccess';

type Choice = {
  key: string;
  title: string;
  line: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  color: string;
  shade: string;
  sticker?: string;
  onPress: () => void;
};

const emptyCode = () => Array.from({ length: BATTLE_CODE_LENGTH }, () => '');

export default function PlayScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, isAndroidStatusBarEnabled } = useTheme();
  const { session } = useAccount();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const phone = width < 720;
  const wide = width >= 960;
  const gutter = phone ? 16 : 32;
  const gap = phone ? 14 : 20;

  const [chars, setChars] = React.useState<string[]>(emptyCode);
  const [nothingCopied, setNothingCopied] = React.useState(false);
  const [rushWordCount, setRushWordCount] = React.useState<number | null>(null);
  const code = chars.join('');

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

  React.useEffect(() => {
    if (!nothingCopied) return undefined;
    const timer = setTimeout(() => setNothingCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [nothingCopied]);

  const rushXp = Math.min(rushWordCount ?? 0, MAX_VOCAB_RUSH_WORDS) * MAX_XP_PER_PAIR;
  const rushReady = (rushWordCount ?? 0) > 0;
  const canJoin = !!session || GUEST_BATTLES_OPEN;

  const join = (value = code) => {
    if (!isCompleteBattleCode(value)) return;
    triggerSelectionHaptic();
    navigation.navigate('Battle', { code: value, join: true });
    setChars(emptyCode());
  };

  const paste = async () => {
    const pasted = cleanBattleCode(await readClipboardText());
    if (isCompleteBattleCode(pasted)) join(pasted);
    else setNothingCopied(true);
  };

  const startBattle = (game: BattleGameKind) => {
    triggerSelectionHaptic();
    if (game === 'grammar') navigation.navigate('BattleGrammarPicker');
    else navigation.navigate('BattleTopicPicker', { pickForBattle: true, game });
  };

  const choices: Choice[] = [
    {
      key: 'tournament',
      title: 'Tournament',
      line: 'Several games, most points wins',
      icon: 'trophy-outline',
      color: '#FFB3C8',
      shade: '#C2306A',
      sticker: '4-5 GAMES',
      onPress: () => {
        triggerSelectionHaptic();
        navigation.navigate('BattleThemePicker');
      },
    },
    { key: 'matching', title: 'Matching', line: 'Match words and translations', icon: 'cards-outline', color: '#9EE0C0', shade: '#0F766E', onPress: () => startBattle('matching') },
    { key: 'writing', title: 'Writing', line: 'Type the English words', icon: 'pencil-outline', color: '#FFC38F', shade: '#C2510C', onPress: () => startBattle('writing') },
    { key: 'grammar', title: 'Grammar', line: 'Answer grammar questions', icon: 'spellcheck', color: '#A9C4FC', shade: '#2563EB', onPress: () => startBattle('grammar') },
  ];
  const perRow = wide ? 4 : 2;
  const rows: Choice[][] = [];
  for (let i = 0; i < choices.length; i += perRow) rows.push(choices.slice(i, i + perRow));

  const boxWidth = phone ? Math.max(34, Math.min(44, Math.floor((width - 2 * gutter - 32 - 12 * 2 - 76 - 48 - 6 * (BATTLE_CODE_LENGTH - 1)) / BATTLE_CODE_LENGTH))) : undefined;
  const codeEntry = (
    <View style={styles.codeRow}>
      <CodeBoxes chars={chars} onChange={setChars} onComplete={join} phone={phone} boxColor="#FFFFFF" boxWidth={boxWidth} />
      <YellowButton
        label="Join"
        onPress={() => join()}
        lift={4}
        reducedMotion={reducedMotion}
        disabled={!isCompleteBattleCode(code)}
        style={{ height: phone ? 52 : 58, paddingHorizontal: phone ? 14 : 24 }}
        textSize={phone ? 16 : 18}
      />
      <Pressable
        onPress={() => void paste()}
        accessibilityRole="button"
        accessibilityLabel={nothingCopied ? 'No code copied' : 'Paste the battle code you copied'}
        style={(state) => [styles.paste, outlined(3), { width: phone ? 48 : 54, height: phone ? 48 : 54 }, pressed(state, 3, reducedMotion), focusRing(state)]}
      >
        <MaterialCommunityIcons name={nothingCopied ? 'cancel' : 'content-paste'} size={22} color={INK} />
      </Pressable>
    </View>
  );

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={{
        paddingTop: getTopSafeAreaInset(Platform.OS, insets.top, isAndroidStatusBarEnabled),
        paddingBottom: insets.bottom + 48,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.column, { paddingHorizontal: gutter, gap: phone ? 18 : 24 }]}>
        <View style={styles.topBar}>
          <BackButton onPress={() => navigation.goBack()} style={styles.back} />
        </View>

        <TournamentBanner
          phone={phone}
          reducedMotion={reducedMotion}
          title="Challenges"
          line={canJoin ? 'Same questions for everyone. Got a code from your teacher? Type it here.' : 'Race your class, or beat your own best.'}
          code={canJoin ? codeEntry : undefined}
          art={phone ? null : <BannerBadge icon="sword-cross" phone={phone} />}
        />

        <View style={[styles.section, { gap: phone ? 14 : 18 }]}>
          <SectionHeading title="Start a battle" count={choices.length} sticker="ways to play" tilt={-3} color="#FFD43B" textColor={colors.text} phone={phone} />
          {session ? (
            rows.map((row) => (
              <View key={row[0].key} style={[styles.row, { gap }]}>
                {row.map((choice, index) => (
                  <PlayCard
                    key={choice.key}
                    title={choice.title}
                    line={choice.line}
                    icon={choice.icon}
                    color={choice.color}
                    shade={choice.shade}
                    sticker={choice.sticker}
                    index={index}
                    phone={phone}
                    reducedMotion={reducedMotion}
                    onPress={choice.onPress}
                    accessibilityLabel={choice.key === 'tournament' ? 'Start a tournament' : `Start a ${choice.title} battle`}
                  />
                ))}
                {row.length < perRow ? Array.from({ length: perRow - row.length }, (_, i) => <View key={i} style={styles.spacer} />) : null}
              </View>
            ))
          ) : (
            <View style={[styles.signIn, outlined(5)]}>
              <Text style={styles.signInText}>
                {canJoin ? 'Sign in to start your own battles and tournaments.' : 'Sign in to race your classmates.'}
              </Text>
              <YellowButton label="Sign in" onPress={() => navigation.navigate('Account')} lift={4} reducedMotion={reducedMotion} style={styles.signInButton} />
            </View>
          )}
        </View>

        <View style={[styles.section, { gap: phone ? 14 : 18 }]}>
          <SectionHeading title="On your own" count={1} sticker="beat your best" tilt={3} color="#9EE0C0" textColor={colors.text} phone={phone} />
          <View style={[styles.row, { gap }]}>
            <PlayCard
              title="Vocab Rush"
              line={rushReady ? 'Your learnt words, against the clock' : 'Learn a few words in Vocabulary first'}
              icon={rushReady ? 'lightning-bolt' : 'lock-outline'}
              color={rushReady ? '#F5B841' : '#E3E6EC'}
              shade={rushReady ? '#7A5300' : '#5A6275'}
              sticker={rushReady ? `UP TO ${rushXp > 999 ? '999+' : rushXp} XP` : undefined}
              phone={phone}
              reducedMotion={reducedMotion}
              accessibilityLabel={rushReady ? `Vocab Rush, up to ${rushXp} XP` : 'Vocab Rush'}
              onPress={() => (rushReady ? navigation.navigate('VocabRush') : navigation.navigate('MainTabs', { screen: 'Vocabulary' }))}
            />
            {wide ? <View style={styles.spacer} /> : null}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { width: '100%', maxWidth: 1080, alignSelf: 'center' },
  back: { marginLeft: -12 },
  topBar: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  codeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  paste: { borderRadius: 999, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  section: { marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  spacer: { flex: 1 },
  signIn: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 18, gap: 12 },
  signInText: { color: INK, fontWeight: '800', fontSize: 16, lineHeight: 22 },
  signInButton: { alignSelf: 'flex-start', paddingHorizontal: 24 },
});
