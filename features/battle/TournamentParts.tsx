import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type PressableStateCallbackType,
  type StyleProp,
  type TextInputKeyPressEventData,
  type ViewStyle,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Text from '../shared/ThemedText';
import { BATTLE_CODE_LENGTH, cleanBattleCode } from './battleLogic';
import { BATTLE_COLORS } from './BattleParts';
import type { BattleCup } from './battleThemes';

export const INK = '#1F2433';
export const YELLOW = '#FFD43B';
const WHITE = '#FFFFFF';
const native = Platform.OS !== 'web';

type PressState = PressableStateCallbackType & { hovered?: boolean; focused?: boolean };

export const outlined = (lift: number): ViewStyle => ({ borderWidth: 2, borderColor: INK, boxShadow: `0px ${lift}px 0px ${INK}` });

let usingKeyboard = false;
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.addEventListener('keydown', () => {
    usingKeyboard = true;
  }, true);
  document.addEventListener('pointerdown', () => {
    usingKeyboard = false;
  }, true);
}

export const focusRing = (state: PressState): ViewStyle | null =>
  Platform.OS === 'web' && state.focused && usingKeyboard
    ? ({ outlineColor: BATTLE_COLORS.button, outlineStyle: 'solid', outlineWidth: 3, outlineOffset: 3 } as ViewStyle)
    : null;

export const pressed = (state: PressState, lift: number, reducedMotion: boolean): ViewStyle => ({
  boxShadow: `0px ${state.pressed ? 1 : lift}px 0px ${INK}`,
  transform: [{ translateY: state.pressed && !reducedMotion ? 3 : 0 }],
});

export function YellowButton({
  label,
  onPress,
  accessibilityLabel,
  lift,
  reducedMotion,
  disabled = false,
  style,
  textSize = 16,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  lift: number;
  reducedMotion: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textSize?: number;
}) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={(state) => [styles.yellow, outlined(lift), style, disabled ? styles.yellowOff : pressed(state, lift, reducedMotion), focusRing(state)]}
    >
      <Text style={[styles.yellowText, { fontSize: textSize }, disabled ? styles.yellowTextOff : null]}>{label}</Text>
    </Pressable>
  );
}

export function CodeBoxes({
  chars,
  onChange,
  onComplete,
  phone,
  boxColor,
  boxWidth,
}: {
  chars: string[];
  onChange: (chars: string[]) => void;
  onComplete: (code: string) => void;
  phone: boolean;
  boxColor: string;
  boxWidth?: number;
}) {
  const refs = useRef<(TextInput | null)[]>([]);
  const [focusedBox, setFocusedBox] = useState<number | null>(null);
  const focusBox = (index: number) => refs.current[Math.max(0, Math.min(BATTLE_CODE_LENGTH - 1, index))]?.focus();

  const type = (index: number, text: string) => {
    const incoming = cleanBattleCode(text);
    const next = [...chars];
    if (!incoming) {
      next[index] = '';
      onChange(next);
      return;
    }
    [...incoming].forEach((char, offset) => {
      if (index + offset < BATTLE_CODE_LENGTH) next[index + offset] = char;
    });
    onChange(next);
    const filled = index + incoming.length;
    if (filled >= BATTLE_CODE_LENGTH) {
      refs.current[BATTLE_CODE_LENGTH - 1]?.blur();
      if (next.every(Boolean)) onComplete(next.join(''));
    } else focusBox(filled);
  };

  const key = (index: number, event: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    if (event.nativeEvent.key !== 'Backspace' || chars[index] || index === 0) return;
    const next = [...chars];
    next[index - 1] = '';
    onChange(next);
    focusBox(index - 1);
  };

  const width = boxWidth ?? (phone ? 44 : 50);
  const height = phone ? 52 : 58;
  const lift = phone ? 3 : 4;
  return (
    <View
      style={[styles.boxes, { gap: width < 44 ? 6 : 8 }]}
      {...({ role: 'group', 'aria-label': 'Tournament code' } as object)}
      accessibilityLabel="Tournament code"
    >
      {Array.from({ length: BATTLE_CODE_LENGTH }, (_, index) => (
        <TextInput
          key={index}
          ref={(input) => {
            refs.current[index] = input;
          }}
          value={chars[index] ?? ''}
          onChangeText={(text) => type(index, text)}
          onKeyPress={(event) => key(index, event)}
          onFocus={() => setFocusedBox(index)}
          onBlur={() => setFocusedBox((current) => (current === index ? null : current))}
          selectTextOnFocus
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          returnKeyType="go"
          onSubmitEditing={() => onComplete(chars.join(''))}
          accessibilityLabel={`Code character ${index + 1} of ${BATTLE_CODE_LENGTH}`}
          style={[
            styles.box,
            outlined(lift),
            { width, height, fontSize: phone ? 22 : 26, backgroundColor: boxColor },
            Platform.OS === 'web'
              ? ({ outlineStyle: focusedBox === index ? 'solid' : 'none', outlineColor: BATTLE_COLORS.button, outlineWidth: 3, outlineOffset: 2 } as object)
              : focusedBox === index
                ? { borderColor: BATTLE_COLORS.button }
                : null,
          ]}
        />
      ))}
    </View>
  );
}

const CONFETTI = [
  { right: 250, top: 22, color: YELLOW, w: 9, h: 14 },
  { right: 196, top: 52, color: '#9EE0C0', w: 12, h: 8 },
  { right: 150, top: 16, color: WHITE, w: 8, h: 12 },
  { right: 70, top: 26, color: '#FFB3C8', w: 11, h: 8 },
  { right: 24, top: 60, color: YELLOW, w: 8, h: 12 },
];
const CONFETTI_PHONE = [
  { right: 118, top: 18, color: YELLOW, w: 8, h: 12 },
  { right: 70, top: 10, color: '#9EE0C0', w: 10, h: 7 },
  { right: 22, top: 22, color: WHITE, w: 7, h: 11 },
];

function Confetti({ piece, delay, reducedMotion }: { piece: (typeof CONFETTI)[number]; delay: number; reducedMotion: boolean }) {
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    drift.setValue(0);
    if (reducedMotion) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(drift, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
        Animated.timing(drift, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [delay, drift, reducedMotion]);
  const translateY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  const rotate = drift.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '25deg'] });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.confetti, { right: piece.right, top: piece.top, width: piece.w, height: piece.h, backgroundColor: piece.color, transform: [{ translateY }, { rotate }] }]}
    />
  );
}

function Crown({ size, reducedMotion }: { size: number; reducedMotion: boolean }) {
  const wobble = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    wobble.setValue(0.5);
    if (reducedMotion) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wobble, { toValue: 1, duration: 450, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
        Animated.timing(wobble, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
        Animated.timing(wobble, { toValue: 0.5, duration: 450, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reducedMotion, wobble]);
  const rotate = wobble.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-8deg', '0deg', '8deg'] });
  const translateY = wobble.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -3, 0] });
  return (
    <Animated.View style={{ transform: [{ translateY }, { rotate }] }}>
      <MaterialCommunityIcons name="crown" size={size} color={YELLOW} />
    </Animated.View>
  );
}

const PODIUM = [
  { place: 2, points: 12, height: 0.7, fill: '#C9D0DC', ink: '#3A4152' },
  { place: 1, points: 15, height: 1, fill: YELLOW, ink: '#4A3500' },
  { place: 3, points: 10, height: 0.54, fill: '#E59A63', ink: '#4A2306' },
];

function Podium({ phone, reducedMotion }: { phone: boolean; reducedMotion: boolean }) {
  const tallest = phone ? 64 : 104;
  return (
    <View style={[styles.podium, { width: phone ? 124 : 240 }]} accessible accessibilityLabel="Each game: 1st 15 points, 2nd 12, 3rd 10">
      {PODIUM.map((step) => (
        <View key={step.place} style={styles.podiumColumn}>
          {step.place === 1 ? <Crown size={phone ? 24 : 34} reducedMotion={reducedMotion} /> : null}
          <Text style={[styles.podiumPoints, { fontSize: phone ? 12 : 15 }]}>{step.points}</Text>
          <View style={[styles.podiumBlock, { height: Math.round(tallest * step.height), backgroundColor: step.fill, borderTopLeftRadius: phone ? 10 : 16, borderTopRightRadius: phone ? 10 : 16 }]}>
            <Text style={[styles.podiumPlace, { color: step.ink, fontSize: phone ? (step.place === 1 ? 24 : 20) : step.place === 1 ? 40 : 32 }]}>{step.place}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function TournamentBanner({
  phone,
  reducedMotion,
  line,
  code,
  title = 'Tournaments',
  art,
}: {
  phone: boolean;
  reducedMotion: boolean;
  line: string;
  code?: ReactNode;
  title?: string;
  art?: ReactNode;
}) {
  return (
    <View style={[styles.banner, { borderRadius: phone ? 24 : 28, paddingTop: phone ? 18 : 26, paddingLeft: phone ? 18 : 28, paddingRight: phone ? 14 : 24 }]}>
      <View style={styles.bubble} />
      {(phone ? CONFETTI_PHONE : CONFETTI).map((piece, index) => (
        <Confetti key={index} piece={piece} delay={index * 700} reducedMotion={reducedMotion} />
      ))}
      <Text style={[styles.bannerTitle, { fontSize: phone ? 30 : 40 }]} accessibilityRole="header">{title}</Text>
      <View style={[styles.bannerRow, { gap: phone ? 10 : 24 }]}>
        <View style={[styles.bannerCopy, { paddingBottom: phone ? 16 : 26 }]}>
          <Text style={[styles.bannerLine, { fontSize: phone ? 14 : 17, lineHeight: phone ? 19 : 23 }]}>{line}</Text>
          {code ? (
            <View style={styles.bannerCode}>
              <Text style={styles.codeLabel}>GOT A CODE?</Text>
              {code}
            </View>
          ) : null}
        </View>
        {art === undefined ? <Podium phone={phone} reducedMotion={reducedMotion} /> : art}
      </View>
    </View>
  );
}

export function BannerBadge({ icon, phone }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; phone: boolean }) {
  const size = phone ? 64 : 104;
  return (
    <View style={[styles.bannerBadge, outlined(phone ? 3 : 5), { width: size, height: size, borderRadius: phone ? 20 : 30, marginBottom: phone ? 18 : 28 }]}>
      <MaterialCommunityIcons name={icon} size={phone ? 36 : 60} color={BATTLE_COLORS.button} />
    </View>
  );
}

export function PlayCard({
  title,
  line,
  icon,
  color,
  shade,
  ink = INK,
  sticker,
  index = 0,
  phone,
  reducedMotion,
  onPress,
  accessibilityLabel,
}: {
  title: string;
  line: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  color: string;
  shade: string;
  ink?: string;
  sticker?: string;
  index?: number;
  phone: boolean;
  reducedMotion: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const [hovered, setHovered] = useState(false);
  const lift = phone ? 5 : 6;
  const tile = phone ? 40 : 52;
  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `${title}. ${line}`}
      style={(state) => [
        styles.playCard,
        outlined(state.pressed ? 1 : lift),
        {
          backgroundColor: color,
          borderRadius: phone ? 24 : 28,
          padding: phone ? 14 : 20,
          minHeight: phone ? 128 : 156,
          transform: [{ translateY: state.pressed && !reducedMotion ? 3 : hovered && !reducedMotion && Platform.OS === 'web' ? -2 : 0 }],
        },
        focusRing(state),
      ]}
    >
      {sticker ? (
        <View style={[styles.cardSticker, outlined(2), { transform: [{ rotate: index % 2 === 0 ? '4deg' : '-4deg' }] }]}>
          <Text style={styles.stickerText}>{sticker}</Text>
        </View>
      ) : null}
      <View style={[styles.iconTile, outlined(2), { width: tile, height: tile, transform: [{ rotate: index % 2 === 0 ? '-5deg' : '5deg' }] }]}>
        <MaterialCommunityIcons name={icon} size={phone ? 22 : 28} color={shade} />
      </View>
      <View style={styles.playCopy}>
        <Text style={[styles.cardName, { color: ink, fontSize: phone ? 19 : 24, lineHeight: phone ? 23 : 29 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {title}
        </Text>
        <Text style={[styles.playLine, { color: ink, fontSize: phone ? 13 : 15, lineHeight: phone ? 17 : 20 }]}>{line}</Text>
      </View>
    </Pressable>
  );
}

export function SectionHeading({ title, count, sticker = 'to play', tilt, color, textColor, phone }: { title: string; count: number; sticker?: string; tilt: number; color: string; textColor: string; phone: boolean }) {
  return (
    <View style={styles.sectionHead}>
      <Text style={[styles.sectionTitle, { color: textColor, fontSize: phone ? 22 : 26 }]} accessibilityRole="header">{title}</Text>
      <View style={[styles.sticker, outlined(2), { backgroundColor: color, transform: [{ rotate: `${tilt}deg` }] }]}>
        <Text style={styles.stickerText}>{`${count} ${sticker}`}</Text>
      </View>
    </View>
  );
}

export type TournamentGroup = {
  key: string;
  section: 'years' | 'classes' | 'vocabulary';
  name: string;
  color: string;
  shade: string;
  ink: string;
  big: boolean;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  cups: BattleCup[];
};

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;

export function GroupCard({
  group,
  index,
  open,
  phone,
  reducedMotion,
  onToggle,
  onPlay,
}: {
  group: TournamentGroup;
  index: number;
  open: boolean;
  phone: boolean;
  reducedMotion: boolean;
  onToggle: () => void;
  onPlay: (cup: BattleCup) => void;
}) {
  const [isPressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const lift = phone ? 5 : 6;
  const tile = phone ? 40 : 52;
  const sunk = isPressed && !reducedMotion;
  const raised = hovered && !isPressed && !reducedMotion && Platform.OS === 'web';
  const count = plural(group.cups.length, 'tournament');

  return (
    <View
      style={[
        styles.card,
        outlined(isPressed ? 1 : lift),
        {
          backgroundColor: group.color,
          borderRadius: phone ? 24 : 28,
          transform: [{ translateY: sunk ? 3 : raised ? -2 : 0 }],
        },
      ]}
    >
      <Pressable
        onPress={onToggle}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${group.name}, ${count}`}
        style={(state) => [styles.cardButton, { padding: phone ? 12 : 20, minHeight: phone ? 124 : 156, borderRadius: phone ? 22 : 26 }, focusRing(state)]}
      >
        <View style={styles.cardHead}>
          <View style={styles.cardTop}>
            {group.icon ? (
              <View style={[styles.iconTile, outlined(2), { width: tile, height: tile, transform: [{ rotate: index % 2 === 0 ? '-5deg' : '5deg' }] }]}>
                <MaterialCommunityIcons name={group.icon} size={phone ? 22 : 28} color={group.shade} />
              </View>
            ) : null}
            <Text
              style={[
                styles.cardName,
                { color: group.ink },
                group.big ? { fontSize: phone ? 46 : 64, lineHeight: phone ? 52 : 70 } : { fontSize: phone ? 17 : 22, lineHeight: phone ? 21 : 27 },
              ]}
              numberOfLines={group.big ? 1 : 2}
            >
              {group.name}
            </Text>
          </View>
          <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={phone ? 24 : 32} color={group.ink} style={styles.chevron} />
        </View>
        <View style={styles.cardFoot}>
          <View style={[styles.countPill, outlined(2), { paddingHorizontal: phone ? 6 : 11, paddingVertical: phone ? 3 : 5, gap: phone ? 3 : 5 }]}>
            <MaterialCommunityIcons name="trophy-outline" size={phone ? 12 : 17} color={group.shade} />
            <Text style={[styles.countText, { fontSize: phone ? 12 : 16 }]} numberOfLines={1}>{count}</Text>
          </View>
        </View>
      </Pressable>
      {open ? (
        <View style={[styles.panel, outlined(2), { marginHorizontal: phone ? 12 : 18, marginBottom: phone ? 14 : 20, borderRadius: phone ? 16 : 20 }]}>
          {group.cups.map((cup, cupIndex) => {
            const topics = cup.races.map((race) => race.theme.title).join(' · ');
            return (
              <View key={cup.id} style={[styles.panelRow, cupIndex > 0 ? styles.panelLine : null, { gap: phone ? 10 : 14 }]}>
                <View style={[styles.number, outlined(2), { backgroundColor: group.color }]}>
                  <Text style={[styles.numberText, { color: group.ink }]}>{cup.number}</Text>
                </View>
                <View style={styles.panelCopy}>
                  <Text style={[styles.panelName, { fontSize: phone ? 14 : 16 }]} numberOfLines={phone ? 3 : 2}>{topics}</Text>
                  <Text style={styles.panelMeta}>{plural(cup.races.length, 'game')}</Text>
                </View>
                <YellowButton
                  label="Play ▶"
                  accessibilityLabel={`Play ${cup.title}`}
                  onPress={() => onPlay(cup)}
                  lift={3}
                  reducedMotion={reducedMotion}
                  style={styles.play}
                  textSize={phone ? 14 : 15}
                />
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  yellow: { minHeight: 44, paddingHorizontal: 18, borderRadius: 14, backgroundColor: YELLOW, alignItems: 'center', justifyContent: 'center' },
  yellowText: { fontWeight: '900', color: INK },
  yellowOff: { backgroundColor: '#E3E6EC', boxShadow: `0px 2px 0px ${INK}` },
  yellowTextOff: { color: '#5A6275' },
  boxes: { flexDirection: 'row', gap: 8 },
  box: { borderRadius: 14, textAlign: 'center', fontWeight: '900', color: INK, padding: 0, textTransform: 'uppercase' },
  confetti: { position: 'absolute', borderRadius: 2 },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  podiumColumn: { flex: 1, alignItems: 'center' },
  podiumPoints: { color: WHITE, fontWeight: '900', marginBottom: 4 },
  podiumBlock: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  podiumPlace: { fontWeight: '900' },
  banner: { backgroundColor: BATTLE_COLORS.button, overflow: 'hidden' },
  bannerBadge: { backgroundColor: WHITE, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-6deg' }] },
  playCard: { flex: 1, minWidth: 0, gap: 12, justifyContent: 'space-between' },
  playCopy: { gap: 2 },
  playLine: { fontWeight: '700' },
  cardSticker: { position: 'absolute', top: -10, right: 12, backgroundColor: YELLOW, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, zIndex: 1 },
  bubble: { position: 'absolute', width: 170, height: 170, borderRadius: 85, left: -40, bottom: -80, backgroundColor: 'rgba(255,255,255,0.1)' },
  bannerTitle: { fontWeight: '900', color: WHITE },
  bannerRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 4 },
  bannerCopy: { flex: 1, minWidth: 0, gap: 16 },
  bannerLine: { fontWeight: '700', color: WHITE },
  bannerCode: { gap: 8 },
  codeLabel: { color: WHITE, fontWeight: '900', fontSize: 13, letterSpacing: 1.2 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  sectionTitle: { fontWeight: '900' },
  sticker: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  stickerText: { fontWeight: '900', fontSize: 13, color: INK },
  card: { flex: 1, minWidth: 0 },
  cardButton: { flexGrow: 1, justifyContent: 'space-between', gap: 10 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  cardTop: { flex: 1, minWidth: 0, gap: 10, alignItems: 'flex-start' },
  chevron: { marginTop: 2, marginRight: -4 },
  iconTile: { backgroundColor: WHITE, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardName: { fontWeight: '900' },
  cardFoot: { flexDirection: 'row', alignItems: 'center' },
  countPill: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1, backgroundColor: WHITE, borderRadius: 999 },
  countText: { fontWeight: '900', color: INK, flexShrink: 1 },
  panel: { backgroundColor: WHITE, paddingHorizontal: 14, paddingVertical: 4 },
  panelRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  panelLine: { borderTopWidth: 1.5, borderTopColor: 'rgba(31,36,51,0.14)' },
  number: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', boxShadow: 'none' },
  numberText: { fontWeight: '900', fontSize: 16 },
  panelCopy: { flex: 1, minWidth: 0, gap: 2 },
  panelName: { fontWeight: '800', color: INK, lineHeight: 20 },
  panelMeta: { fontWeight: '700', fontSize: 13, color: '#5A6275' },
  play: { borderRadius: 999, paddingHorizontal: 14 },
});
