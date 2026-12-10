import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../types/navigationTypes';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import BackButton from '../shared/BackButton';
import { useTheme } from '../settings/ThemeContext';
import { useAccount } from '../account/AccountContext';
import { DesktopTypographyProvider } from '../shared/DesktopTypography';
import { getDesktopContentMaxWidth, getTopSafeAreaInset, isDesktopWebWidth } from '../shared/responsiveLayout';
import useReducedMotion from '../shared/useReducedMotion';
import { getLearningLibrary } from '../progress/learningLibrary';
import { getKnownVocabularyWords, MAX_VOCAB_RUSH_WORDS } from '../vocabulary/knownWords';
import { MAX_XP_PER_PAIR } from '../vocabulary/vocabRush/VocabRushGame';
import { getPlaySummary, type PlaySummary } from './playLogic';

type MaterialIconName = React.ComponentProps<typeof MaterialIcons>['name'];

// Same chunky tiles as Home: a fill, a darker bottom edge, a sticker in the corner.
const MODE_COLORS = {
  battle: { fill: '#FF8F70', edge: '#D9603F' },
  rush: { fill: '#F5B841', edge: '#C98A12' },
  words: { fill: '#5BC783', edge: '#2F9657' },
} as const;

type Mode = {
  key: keyof typeof MODE_COLORS;
  icon: MaterialIconName;
  title: string;
  description: string;
  sticker?: string;
  disabled?: boolean;
  onPress: () => void;
};

export default function PlayScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, isAndroidStatusBarEnabled } = useTheme();
  const { session } = useAccount();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isDesktopWeb = isDesktopWebWidth(windowWidth, undefined, windowHeight);
  const desktopContentMaxWidth = getDesktopContentMaxWidth(windowWidth, 'fit', windowHeight);
  const topContentInset = getTopSafeAreaInset(Platform.OS, insets.top, isAndroidStatusBarEnabled);
  const wide = windowWidth >= 700;
  const pageGutter = wide ? 24 : 16;

  const [summary, setSummary] = React.useState<PlaySummary | null>(null);

  // Reload on focus: a review or a Vocab Rush finished elsewhere changes the numbers.
  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      Promise.all([getLearningLibrary(), getKnownVocabularyWords(MAX_VOCAB_RUSH_WORDS)])
        .then(([library, rushWords]) => {
          if (active) setSummary(getPlaySummary(library, rushWords.length, new Date()));
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [])
  );

  const rushWordCount = summary?.rushWordCount ?? 0;
  const rushXp = Math.min(rushWordCount, MAX_VOCAB_RUSH_WORDS) * MAX_XP_PER_PAIR;
  const dueWordCount = summary?.dueWordCount ?? 0;

  const modes: Mode[] = [
    {
      key: 'battle',
      icon: 'groups',
      title: 'Battle',
      description: session ? 'Start a race or join with a code' : 'Sign in to race your classmates',
      onPress: () => (session ? navigation.navigate('Battle') : navigation.navigate('Account')),
    },
    {
      key: 'rush',
      icon: 'bolt',
      title: 'Vocab Rush',
      description: rushWordCount > 0 ? 'All your words, against the clock' : 'Learn a few words first',
      sticker: rushWordCount > 0 ? `${rushXp > 999 ? '999+' : rushXp} XP` : undefined,
      disabled: rushWordCount === 0,
      onPress: () => navigation.navigate('VocabRush'),
    },
    {
      key: 'words',
      icon: 'bookmark',
      title: 'My words',
      description: summary && summary.learntWordCount > 0 ? `${summary.learntWordCount} words learnt` : 'Every word you learn lands here',
      sticker: dueWordCount > 0 ? `${dueWordCount} to review` : undefined,
      onPress: () => navigation.navigate('MyWords'),
    },
  ];

  return (
    <DesktopTypographyProvider mode="fit">
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={{ paddingTop: topContentInset, paddingBottom: insets.bottom + 40 }}
      >
        <View style={[styles.contentWrap, isDesktopWeb && { maxWidth: desktopContentMaxWidth }]}>
          <BackButton onPress={() => navigation.goBack()} />

          <View style={[styles.column, { paddingHorizontal: pageGutter }]}>
            <Text style={[styles.title, { color: colors.text, fontSize: wide ? 40 : 30 }]} accessibilityRole="header">
              Challenges
            </Text>

            {modes.map((mode) => {
              const { fill, edge } = MODE_COLORS[mode.key];
              return (
                <Pressable
                  key={mode.key}
                  onPress={mode.onPress}
                  disabled={mode.disabled}
                  accessibilityRole="button"
                  accessibilityLabel={mode.sticker ? `${mode.title}, ${mode.sticker}` : mode.title}
                  accessibilityHint={mode.description}
                  accessibilityState={{ disabled: !!mode.disabled }}
                  android_ripple={{ color: 'rgba(255,255,255,0.26)' }}
                  style={({ pressed }) => [
                    styles.tile,
                    {
                      backgroundColor: fill,
                      boxShadow: pressed ? `0px 1px 0px ${edge}` : `0px 5px 0px ${edge}`,
                      transform: [{ translateY: pressed && !reducedMotion ? 4 : 0 }],
                      opacity: mode.disabled ? 0.55 : 1,
                    },
                  ]}
                >
                  <View style={styles.tileTitleRow}>
                    <MaterialIcons name={mode.icon} size={34} color="#FFFFFF" />
                    <Text style={styles.tileTitle} numberOfLines={1}>{mode.title}</Text>
                  </View>
                  <Text style={styles.tileDescription} numberOfLines={2}>{mode.description}</Text>
                  {!!mode.sticker && (
                    <View style={[styles.sticker, { backgroundColor: edge }]}>
                      <Text style={styles.stickerText} numberOfLines={1}>{mode.sticker}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </DesktopTypographyProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  contentWrap: { width: '100%', alignSelf: 'center' },
  column: { gap: 20 },
  title: { fontWeight: '900', marginBottom: 4 },
  tile: {
    minHeight: 130,
    borderRadius: 24,
    paddingVertical: 24,
    paddingHorizontal: 20,
    marginBottom: 5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tileTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  tileTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: 26 },
  tileDescription: { color: '#FFFFFF', fontWeight: '600', fontSize: 15, lineHeight: 20, opacity: 0.95, textAlign: 'center' },
  sticker: {
    position: 'absolute',
    top: -12,
    right: 16,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  stickerText: { color: '#FFFFFF', fontWeight: '900', fontSize: 13, letterSpacing: 0.3 },
});
