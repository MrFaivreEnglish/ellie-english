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
import { getKnownVocabularyWords, MAX_VOCAB_RUSH_WORDS } from '../vocabulary/knownWords';
import { MAX_XP_PER_PAIR } from '../vocabulary/vocabRush/VocabRushGame';
import { GUEST_BATTLES_OPEN } from './challengesAccess';

type MaterialIconName = React.ComponentProps<typeof MaterialIcons>['name'];

// Same chunky tiles as Home: a fill, a darker bottom edge, a sticker in the corner.
const MODE_COLORS = {
  battle: { fill: '#FF8F70', edge: '#D9603F', ink: '#B5482A' },
  rush: { fill: '#F5B841', edge: '#C98A12', ink: '#9A6A0C' },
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

  const modes: (Mode & { action: string })[] = [
    {
      key: 'battle',
      icon: 'groups',
      title: 'Battle',
      description: session
        ? 'Race your classmates on the same words'
        : GUEST_BATTLES_OPEN ? 'Join your class with a code' : 'Sign in to race your classmates',
      action: session ? 'Play now' : GUEST_BATTLES_OPEN ? 'Join' : 'Sign in',
      onPress: () => (session || GUEST_BATTLES_OPEN ? navigation.navigate('Battle') : navigation.navigate('Account')),
    },
    {
      key: 'rush',
      icon: rushReady ? 'bolt' : 'lock',
      title: 'Vocab Rush',
      description: rushReady ? 'Your learnt words, against the clock' : 'Learn a few words in Vocabulary first',
      action: 'Play now',
      sticker: rushReady ? `up to ${rushXp > 999 ? '999+' : rushXp} XP` : undefined,
      disabled: !rushReady,
      onPress: () => navigation.navigate('VocabRush'),
    },
  ];

  const tileStyle = (mode: Mode) => ({ pressed }: { pressed: boolean }) => {
    const { fill, edge } = MODE_COLORS[mode.key];
    return [
      styles.tile,
      {
        backgroundColor: fill,
        boxShadow: pressed ? `0px 1px 0px ${edge}` : `0px 5px 0px ${edge}`,
        transform: [{ translateY: pressed && !reducedMotion ? 4 : 0 }],
        opacity: mode.disabled ? 0.7 : 1,
      },
    ];
  };

  const renderSticker = (mode: Mode) =>
    mode.sticker ? (
      <View style={[styles.sticker, { backgroundColor: MODE_COLORS[mode.key].edge }]}>
        <Text style={styles.stickerText} numberOfLines={1}>{mode.sticker}</Text>
      </View>
    ) : null;

  return (
    <DesktopTypographyProvider mode="fit">
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={{ paddingTop: topContentInset, paddingBottom: insets.bottom + 40 }}
      >
        <View style={[styles.contentWrap, isDesktopWeb && { maxWidth: desktopContentMaxWidth }]}>
          <BackButton onPress={() => navigation.goBack()} />

          <View style={[styles.column, { paddingHorizontal: pageGutter }]}>
            <View>
              <Text style={[styles.title, { color: colors.text, fontSize: wide ? 40 : 32 }]} accessibilityRole="header">
                Challenges
              </Text>
              <Text style={[styles.subtitle, { color: colors.secondaryText }]}>Test what you know, alone or against your class.</Text>
            </View>

            {modes.map((mode) => (
              <View key={mode.key}>
                <Pressable
                  onPress={mode.onPress}
                  disabled={mode.disabled}
                  accessibilityRole="button"
                  accessibilityLabel={mode.sticker ? `${mode.title}, ${mode.sticker}` : mode.title}
                  accessibilityHint={mode.description}
                  accessibilityState={{ disabled: !!mode.disabled }}
                  android_ripple={{ color: 'rgba(255,255,255,0.26)' }}
                  style={tileStyle(mode)}
                >
                  <View style={[styles.decorCircle, styles.decorCircleBig]} />
                  <View style={[styles.decorCircle, styles.decorCircleSmall]} />
                  <View style={styles.battleRow}>
                    <View style={styles.battleCopy}>
                      <Text style={styles.battleTitle}>{mode.title}</Text>
                      <Text style={styles.battleDescription}>{mode.description}</Text>
                      {!mode.disabled && (
                        <View style={styles.playPill}>
                          <Text style={[styles.playPillText, { color: MODE_COLORS[mode.key].ink }]}>{mode.action}</Text>
                          <MaterialIcons name="arrow-forward" size={16} color={MODE_COLORS[mode.key].ink} />
                        </View>
                      )}
                    </View>
                    <View style={[styles.iconBubble, styles.iconBubbleBig]}>
                      <MaterialIcons name={mode.icon} size={38} color="#FFFFFF" />
                    </View>
                  </View>
                </Pressable>
                {renderSticker(mode)}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </DesktopTypographyProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  contentWrap: { width: '100%', alignSelf: 'center' },
  column: { gap: 16 },
  title: { fontWeight: '900' },
  subtitle: { fontWeight: '600', fontSize: 16, lineHeight: 22, marginTop: 2 },
  tile: { borderRadius: 22, marginBottom: 5, overflow: 'hidden' },
  decorCircle: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.16)' },
  decorCircleBig: { width: 130, height: 130, borderRadius: 65, right: -30, top: -40 },
  decorCircleSmall: { width: 54, height: 54, borderRadius: 27, left: -16, bottom: -22 },
  battleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 18 },
  battleCopy: { flex: 1, gap: 4, alignItems: 'flex-start' },
  battleTitle: { color: '#FFFFFF', fontWeight: '900', fontSize: 23, lineHeight: 28 },
  battleDescription: { color: '#FFFFFF', fontWeight: '700', fontSize: 14, lineHeight: 19 },
  playPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 6,
    marginTop: 5,
  },
  playPillText: { fontWeight: '900', fontSize: 14 },
  iconBubble: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBubbleBig: { width: 68, height: 68, borderRadius: 34 },
  sticker: {
    position: 'absolute',
    top: -11,
    right: 10,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  stickerText: { color: '#FFFFFF', fontWeight: '900', fontSize: 13, letterSpacing: 0.3 },
});
