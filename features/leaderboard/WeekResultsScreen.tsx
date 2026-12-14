import React from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  findNodeHandle,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAudioPlayer } from 'expo-audio';
import { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop, Svg } from 'react-native-svg';
import type { RootStackParamList } from '../../types/navigationTypes';
import Text from '../shared/ThemedText';
import useReducedMotion from '../shared/useReducedMotion';
import { triggerSuccessHaptic } from '../shared/haptics';
import { BEST_SUCCESS_SOUND, BIG_SUCCESS_SOUND, restartSoundEffect, SOUND_EFFECT_OPTIONS } from '../shared/soundEffects';
import AccountAvatar from '../account/AccountAvatar';
import { useAccount } from '../account/AccountContext';
import { useTheme } from '../settings/ThemeContext';
import { rememberWeekWin } from './weekResultsStorage';
import { avatarColourFor, initialOf, type LeaderboardRow } from './leaderboardLogic';
import {
  climbStickerLabel,
  formatCount,
  ordinalSuffix,
  placesClimbed,
  weekResultsAnnouncement,
  weekResultsKind,
  xpLine,
} from './weekResultsLogic';

// The full-screen moment that closes a leaderboard week: a climb screen for 4th place and below,
// a gold, silver or bronze medal screen for the podium. One sequence of about three seconds plays
// once; a tap outside the button jumps to the end. Colours are the design's own, in both themes.

const SPRING = Easing.bezier(0.34, 1.56, 0.64, 1);
const EASE_OUT = Easing.out(Easing.cubic);

const BLUE = '#13609F';
const BLUE_EDGE = '#0E4A7C';
const ME_BLUE = '#1A7FD4';
const INK = '#1E293B';
const MUTED = '#64748B';
const CARD_EDGE = '#DCE3EE';
const STICKER = { fill: '#FFE27A', text: '#4A3699', edge: '#C9A93A' };

const PODIUM = {
  1: { fill: '#F2B544', edge: '#C98D1F', ink: '#3D2A05', height: 88 },
  2: { fill: '#CBD5E1', edge: '#94A3B8', ink: '#1F2937', height: 68 },
  3: { fill: '#D9925B', edge: '#A9683A', ink: '#2E1A0A', height: 54 },
} as const;

const MEDAL = {
  1: { glow: ['#FFE7A0', '#FFF3D1', '#FFF8E6'], disc: '#F2B544', ring: '#FFD772', edge: '#C98D1F', number: '#3D2A05', small: '#6B4E0B', cardEdge: '#F2DDA0' },
  2: { glow: ['#D8E0EB', '#EEF2F7', '#F8FAFC'], disc: '#CBD5E1', ring: '#E2E8F0', edge: '#94A3B8', number: '#1F2937', small: '#334155', cardEdge: '#CBD5E1' },
  3: { glow: ['#F4D3B8', '#FBEBDD', '#FDF6F0'], disc: '#D9925B', ring: '#E8B48A', edge: '#A9683A', number: '#2E1A0A', small: '#6B3A17', cardEdge: '#EBCDB3' },
} as const;

const CONFETTI_COLOURS = ['#F2B544', '#1A7FD4', '#8B6CF0', '#34C8B4', '#EF7A6B', '#FFE27A'];

// Second, first, third: the winner stands in the middle.
const PODIUM_ORDER = [2, 1, 3] as const;

const CLIMB_CARD_HEIGHT = 300;
const CLIMB_CARD_PADDING = 24;
const TRACK_AVATAR = 72;
const TRACK_HEIGHT = CLIMB_CARD_HEIGHT - CLIMB_CARD_PADDING * 2;

type Route = RouteProp<RootStackParamList, 'WeekResults'>;

// ---------------------------------------------------------------------------------------------
// Timeline: every animated value of the screen, its final value and the animation that gets it
// there. Skipping stops them all and sets each to its final value.
// ---------------------------------------------------------------------------------------------

type Step = { value: Animated.Value; final: number; animation: Animated.CompositeAnimation };

class Timeline {
  steps: Step[] = [];
  animate: boolean;

  constructor(animate: boolean) {
    this.animate = animate;
  }

  value(delay: number, duration: number, easing: (t: number) => number = SPRING, final = 1) {
    const value = new Animated.Value(this.animate ? 0 : final);
    if (this.animate) {
      this.steps.push({
        value,
        final,
        animation: Animated.timing(value, { toValue: final, duration, delay, easing, useNativeDriver: Platform.OS !== 'web' }),
      });
    }
    return value;
  }

  // Rises 16px and fades in.
  rise(delay: number, duration = 520) {
    return this.value(delay, duration);
  }

  // Fades in, nothing else.
  fade(delay: number, duration = 420) {
    return this.value(delay, duration, EASE_OUT);
  }
}

const clamped = (value: Animated.Value) =>
  value.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });

const riseStyle = (value: Animated.Value, distance = 16) => ({
  opacity: clamped(value),
  transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
});

const popStyle = (value: Animated.Value, from = 0.6) => ({
  opacity: clamped(value),
  transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }],
});

const fadeStyle = (value: Animated.Value) => ({ opacity: clamped(value) });

const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

// ---------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------

function Avatar({ row, size, radius, ring, outerRing }: {
  row: Pick<LeaderboardRow, 'avatarId' | 'colorId' | 'name' | 'key' | 'me'>;
  size: number;
  radius: number;
  ring?: { width: number; color: string };
  outerRing?: string;
}) {
  const inner = row.avatarId ? (
    <AccountAvatar avatarId={row.avatarId} colorId={row.colorId} size={size} />
  ) : (
    <View
      style={[
        styles.initialAvatar,
        { width: size, height: size, borderRadius: radius, backgroundColor: row.me ? ME_BLUE : avatarColourFor(row.key).fill },
      ]}
    >
      <Text style={[styles.initial, { fontSize: Math.round(size * 0.42) }]}>{initialOf(row.name)}</Text>
    </View>
  );

  const ringed = ring ? (
    <View style={{ borderRadius: radius + ring.width, borderWidth: ring.width, borderColor: ring.color, overflow: 'hidden' }}>{inner}</View>
  ) : inner;

  return outerRing ? (
    <View style={{ borderRadius: radius + (ring?.width ?? 0) + 3, borderWidth: 3, borderColor: outerRing }}>{ringed}</View>
  ) : ringed;
}

function Background({ kind, place }: { kind: 'climb' | 'medal'; place: number }) {
  if (kind === 'climb') {
    return (
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" {...hidden}>
        <Defs>
          <RadialGradient id="weekBg" cx="50%" cy="0%" rx="120%" ry="55%" fx="50%" fy="0%">
            <Stop offset="0" stopColor="#D3E6FA" />
            <Stop offset="0.62" stopColor="#EFF4FD" />
            <Stop offset="1" stopColor="#EFF4FD" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#weekBg)" />
      </Svg>
    );
  }
  const medal = MEDAL[place as 1 | 2 | 3];
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" {...hidden}>
      <Defs>
        <RadialGradient id="weekBg" cx="50%" cy="30%" rx="90%" ry="45%" fx="50%" fy="30%">
          <Stop offset="0" stopColor={medal.glow[0]} />
          <Stop offset="0.5" stopColor={medal.glow[1]} />
          <Stop offset="1" stopColor={medal.glow[2]} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={medal.glow[2]} />
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#weekBg)" />
    </Svg>
  );
}

// One digit of the place, spinning like an odometer: at least one full turn, then it settles.
function OdometerDigit({ digit, value, fontSize, lineHeight, color }: {
  digit: number;
  value: Animated.Value;
  fontSize: number;
  lineHeight: number;
  color: string;
}) {
  const strip = React.useMemo(() => [...Array(10).keys(), ...Array(10).keys()], []);
  const travel = (10 + digit) * lineHeight;
  return (
    <View style={{ height: lineHeight, overflow: 'hidden' }}>
      {/* Sizes the column to the digit it settles on. */}
      <Text style={[styles.place, { fontSize, lineHeight, color, opacity: 0 }]}>{digit}</Text>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, -travel] }) }] },
        ]}
      >
        {strip.map((n, index) => (
          <Text key={index} style={[styles.place, { fontSize, lineHeight, color, textAlign: 'center' }]}>{n}</Text>
        ))}
      </Animated.View>
    </View>
  );
}

function RollingPlace({ place, digitValues, fontSize, color }: {
  place: number;
  digitValues: Animated.Value[];
  fontSize: number;
  color: string;
}) {
  const lineHeight = Math.round(fontSize * 1.12);
  const text = formatCount(place);
  let digitIndex = 0;
  return (
    <View style={styles.placeRow} {...hidden}>
      {Array.from(text).map((char, index) => {
        if (char === ',') {
          return <Text key={index} style={[styles.place, { fontSize, lineHeight, color }]}>,</Text>;
        }
        const value = digitValues[digitIndex];
        digitIndex += 1;
        return <OdometerDigit key={index} digit={Number(char)} value={value} fontSize={fontSize} lineHeight={lineHeight} color={color} />;
      })}
      <Text style={[styles.placeSuffix, { fontSize: Math.round(fontSize * 0.45), lineHeight: Math.round(fontSize * 0.62), color }]}>
        {ordinalSuffix(place)}
      </Text>
    </View>
  );
}

type PodiumSteps = Record<number, { bar: Animated.Value; avatar: Animated.Value }>;

function MiniPodium({ top, steps, markMe }: { top: LeaderboardRow[]; steps: PodiumSteps; markMe: boolean }) {
  const byPlace = new Map(top.map((row) => [row.place, row]));
  return (
    <View style={styles.podium}>
      {PODIUM_ORDER.map((place) => {
        const row = byPlace.get(place);
        if (!row) return <View key={place} style={styles.podiumColumn} />;
        const colours = PODIUM[place];
        const isMe = markMe && row.me;
        const step = steps[place];
        return (
          <View
            key={place}
            style={styles.podiumColumn}
            accessible
            accessibilityLabel={`${place === 1 ? '1st' : place === 2 ? '2nd' : '3rd'} place, ${isMe ? 'You' : row.name}, ${formatCount(row.xp)} XP`}
          >
            <Animated.View style={[styles.podiumTop, popStyle(step.avatar)]}>
              <Avatar
                row={row}
                size={40}
                radius={13}
                ring={isMe ? { width: 3, color: '#FFFFFF' } : undefined}
                outerRing={isMe ? BLUE : undefined}
              />
              {isMe ? (
                <View style={styles.youPill}>
                  <Text style={styles.youPillText}>You</Text>
                </View>
              ) : (
                <Text style={styles.podiumName} numberOfLines={1}>{row.name}</Text>
              )}
            </Animated.View>
            <Animated.View
              style={[
                styles.podiumBar,
                {
                  height: colours.height,
                  backgroundColor: colours.fill,
                  boxShadow: `0px 4px 0px ${colours.edge}`,
                  transformOrigin: 'bottom',
                  transform: [{ scaleY: step.bar.interpolate({ inputRange: [0, 1], outputRange: [0.001, 1] }) }],
                },
              ]}
            >
              <Text style={[styles.podiumPlace, { color: colours.ink }]}>{place}</Text>
              <Text style={[styles.podiumXp, { color: colours.ink }]} numberOfLines={1}>{formatCount(row.xp)}</Text>
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

// 36 slices of 10°, every other one filled, fading towards the edge.
const SUNBURST_PATH = (() => {
  const radius = 180;
  const parts: string[] = [];
  for (let i = 0; i < 36; i += 2) {
    const a = (i * 10 * Math.PI) / 180;
    const b = ((i + 1) * 10 * Math.PI) / 180;
    parts.push(
      `M${radius},${radius} L${(radius + radius * Math.cos(a)).toFixed(2)},${(radius + radius * Math.sin(a)).toFixed(2)} ` +
      `A${radius},${radius} 0 0 1 ${(radius + radius * Math.cos(b)).toFixed(2)},${(radius + radius * Math.sin(b)).toFixed(2)} Z`
    );
  }
  return parts.join(' ');
})();

function Sunburst({ colour, value }: { colour: string; value: Animated.Value }) {
  return (
    <Animated.View
      {...hidden}
      pointerEvents="none"
      style={[
        styles.sunburst,
        {
          opacity: clamped(value),
          transform: [
            { scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
            { rotate: value.interpolate({ inputRange: [0, 1], outputRange: ['-30deg', '0deg'] }) },
          ],
        },
      ]}
    >
      <Svg width={360} height={360}>
        <Defs>
          <RadialGradient id="rays" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colour} stopOpacity={0.55} />
            <Stop offset="1" stopColor={colour} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Path d={SUNBURST_PATH} fill="url(#rays)" />
      </Svg>
    </Animated.View>
  );
}

const CONFETTI = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * Math.PI * 2 + ((i * 37) % 10) / 20;
  const distance = 120 + ((i * 53) % 60);
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance * 0.8 - 20,
    spin: ((i * 71) % 360) - 180,
    colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
    wide: i % 3 === 0,
  };
});

function Confetti({ value }: { value: Animated.Value }) {
  return (
    <View {...hidden} pointerEvents="none" style={styles.confettiOrigin}>
      {CONFETTI.map((piece, index) => (
        <Animated.View
          key={index}
          style={[
            styles.confettiPiece,
            {
              width: piece.wide ? 12 : 8,
              height: piece.wide ? 8 : 12,
              backgroundColor: piece.colour,
              opacity: value.interpolate({ inputRange: [0, 0.05, 0.7, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateX: value.interpolate({ inputRange: [0, 1], outputRange: [0, piece.x] }) },
                { translateY: value.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, piece.y, piece.y + 40] }) },
                { rotate: value.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${piece.spin}deg`] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const RIBBON_WIDTH = 34;
const RIBBON_LENGTH = 104;
const RIBBON_NOTCH = 14;
const RIBBON_BOX = 160;
const MEDAL_TOP = 6;
const MEDAL_SIZE = 124;
const MEDAL_CENTRE = MEDAL_TOP + MEDAL_SIZE / 2;

// One tail, hanging from (x, 0), with a V cut at the end.
const ribbonTail = (x: number) => {
  const left = x - RIBBON_WIDTH / 2;
  const right = x + RIBBON_WIDTH / 2;
  return `M${left},0 L${right},0 L${right},${RIBBON_LENGTH} L${x},${RIBBON_LENGTH - RIBBON_NOTCH} L${left},${RIBBON_LENGTH} Z`;
};

function Medal({ place, stamp }: { place: 1 | 2 | 3; stamp: Animated.Value }) {
  const medal = MEDAL[place];
  return (
    <Animated.View
      style={{
        alignItems: 'center',
        opacity: stamp.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
        transform: [
          { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [1.8, 1] }) },
          { rotate: stamp.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '0deg'] }) },
        ],
      }}
    >
      {/* Two ribbon tails with notched ends, hanging from behind the medal. */}
      <View {...hidden} style={styles.ribbons}>
        <Svg width={RIBBON_BOX} height={RIBBON_BOX}>
          {[
            { x: RIBBON_BOX / 2 - 24, angle: 22, fill: BLUE },
            { x: RIBBON_BOX / 2 + 24, angle: -22, fill: ME_BLUE },
          ].map((tail) => (
            <G key={tail.angle} transform={`rotate(${tail.angle} ${tail.x} 0)`}>
              <Path d={ribbonTail(tail.x)} fill={tail.fill} />
              <Rect x={tail.x - 3} y={0} width={6} height={RIBBON_LENGTH - RIBBON_NOTCH - 4} fill="#FFFFFF" opacity={0.3} />
            </G>
          ))}
        </Svg>
      </View>
      <View style={[styles.medalDisc, { backgroundColor: medal.disc, boxShadow: `0px 5px 0px ${medal.edge}` }]} {...hidden}>
        <View style={[styles.medalInnerRing, { borderColor: medal.ring }]} />
        <Text style={[styles.medalNumber, { color: medal.number }]}>{place}</Text>
      </View>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------------------------

export default function WeekResultsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { params } = useRoute<Route>();
  const { results, replay = false, from = 'home' } = params;
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { accountAvatarId, accountAvatarColorId, session } = useAccount();
  const { isPixelUnlocked, unlockPixelMode } = useTheme();
  const reducedMotion = useReducedMotion();
  const place = results.place ?? 0;
  const kind = weekResultsKind(Math.max(place, 1));
  const gained = placesClimbed(results);
  const showTrack = kind === 'climb' && gained != null;
  const medalPlace = (kind === 'medal' ? place : 1) as 1 | 2 | 3;
  const animate = !replay && !reducedMotion;
  const announcement = weekResultsAnnouncement(results);

  const wonPixelMode = React.useRef(place === 1 && !isPixelUnlocked).current;
  const accountId = session?.user.id;
  React.useEffect(() => {
    if (place !== 1) return;
    unlockPixelMode();
    if (accountId) void rememberWeekWin(accountId);
  }, [accountId, place, unlockPixelMode]);

  const bigPlayer = useAudioPlayer(kind === 'medal' && place === 1 ? BEST_SUCCESS_SOUND : BIG_SUCCESS_SOUND, SOUND_EFFECT_OPTIONS);

  const me = {
    place,
    name: session?.user.displayName ?? 'You',
    xp: results.xp,
    me: true,
    key: 'me',
    avatarId: accountAvatarId ?? null,
    colorId: accountAvatarColorId ?? null,
  };
  // The student's own picture is on their device, so their podium column shows it even if the
  // server did not have it when the week closed.
  const top = results.top.map((row) => (row.me ? { ...row, avatarId: me.avatarId ?? row.avatarId, colorId: me.colorId ?? row.colorId } : row));

  // Built once: the whole sequence, in ms from the moment the screen appears.
  const plan = React.useRef<ReturnType<typeof buildPlan> | null>(null);
  if (!plan.current) plan.current = buildPlan(new Timeline(animate), { kind, place, showTrack, top: results.top });
  const { timeline, values, settleAt, buttonAt } = plan.current;

  const [buttonReady, setButtonReady] = React.useState(!animate);
  // The gradient is drawn at the card's measured size: on Android a percentage-sized Svg can keep the size of
  // the first layout and leave part of the card uncoloured.
  const [climbCardSize, setClimbCardSize] = React.useState<{ width: number; height: number } | null>(null);
  const running = React.useRef<Animated.CompositeAnimation | null>(null);
  const timers = React.useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const celebrated = React.useRef(false);
  const titleRef = React.useRef<View>(null);

  const celebrate = React.useCallback(() => {
    if (celebrated.current || replay) return;
    celebrated.current = true;
    restartSoundEffect(bigPlayer);
    triggerSuccessHaptic();
  }, [bigPlayer, replay]);

  const skip = React.useCallback(() => {
    if (!running.current) return;
    running.current.stop();
    running.current = null;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    timeline.steps.forEach((step) => step.value.setValue(step.final));
    setButtonReady(true);
    celebrate();
  }, [celebrate, timeline]);

  React.useEffect(() => {
    if (animate && timeline.steps.length > 0) {
      const all = Animated.parallel(timeline.steps.map((step) => step.animation));
      running.current = all;
      all.start(({ finished }) => {
        if (finished) running.current = null;
      });
      timers.current.push(setTimeout(() => setButtonReady(true), buttonAt));
      timers.current.push(setTimeout(celebrate, settleAt));
    } else if (!replay) {
      celebrate();
    }

    // The result as one sentence, and focus on the title.
    if (announcement) {
      try {
        AccessibilityInfo.announceForAccessibility(announcement);
      } catch {}
    }
    const focusTimer = setTimeout(() => {
      const node = titleRef.current ? findNodeHandle(titleRef.current) : null;
      if (node) {
        try {
          AccessibilityInfo.setAccessibilityFocus(node);
        } catch {}
      }
    }, 350);

    return () => {
      running.current?.stop();
      timers.current.forEach(clearTimeout);
      clearTimeout(focusTimer);
    };
    // Plays once per screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startNewWeek = () => {
    if (from === 'leaderboard') {
      navigation.goBack();
    } else {
      navigation.replace('Leaderboard', { focusTitle: true });
    }
  };

  const contentWidth = Math.min(windowWidth, 480);
  // The text column of the climb card, so a long place still fits on one line.
  const placeColumnWidth = contentWidth - 40 - CLIMB_CARD_PADDING * 2 - TRACK_AVATAR - 18;
  const placeText = formatCount(place);
  const placeEstimate = placeText.replace(/,/g, '').length * 0.62 + (placeText.match(/,/g)?.length ?? 0) * 0.28 + 0.6;
  const placeFontSize = Math.max(34, Math.min(58, Math.floor(placeColumnWidth / placeEstimate)));
  const title = kind === 'medal' ? 'You made the podium!' : 'Week finished!';

  const header = (
    <View style={styles.header}>
      <Animated.View style={[styles.pill, riseStyle(values.pill)]}>
        <Text style={styles.pillText}>LAST WEEK</Text>
      </Animated.View>
      <Animated.View style={riseStyle(values.title)}>
        <View ref={titleRef} accessible accessibilityRole="header" accessibilityLabel={title}>
          <Text style={[styles.title, { color: kind === 'medal' ? MEDAL[medalPlace].number : INK }]}>{title}</Text>
        </View>
      </Animated.View>
    </View>
  );

  const button = (
    <Animated.View style={riseStyle(values.button)}>
      <Pressable
        onPress={startNewWeek}
        disabled={!buttonReady}
        style={({ pressed }) => [
          styles.button,
          { boxShadow: pressed ? `0px 1px 0px ${BLUE_EDGE}` : `0px 4px 0px ${BLUE_EDGE}`, transform: [{ translateY: pressed ? 3 : 0 }] },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Start the new week"
        accessibilityState={{ disabled: !buttonReady }}
      >
        <Text style={styles.buttonText}>Start the new week</Text>
      </Pressable>
    </Animated.View>
  );

  const renderClimb = () => (
    <>
      {header}
      <Animated.View
        style={[styles.climbCard, showTrack ? { height: CLIMB_CARD_HEIGHT } : null, popStyle(values.card)]}
        accessible
        accessibilityLabel={announcement}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setClimbCardSize((current) => (current?.width === width && current.height === height ? current : { width, height }));
        }}
      >
        {climbCardSize && (
          <Svg style={StyleSheet.absoluteFill} width={climbCardSize.width} height={climbCardSize.height} {...hidden}>
            <Defs>
              <LinearGradient id="climbCard" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#13609F" />
                <Stop offset="1" stopColor="#0E4A7C" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width={climbCardSize.width} height={climbCardSize.height} fill="url(#climbCard)" />
          </Svg>
        )}

        {showTrack ? (
          <View style={styles.track} {...hidden}>
            <View style={styles.trackLine} />
            <View style={styles.trackDot} />
            <Animated.View
              style={[
                styles.trackAvatar,
                { transform: [{ translateY: values.climb.interpolate({ inputRange: [0, 1], outputRange: [TRACK_HEIGHT - TRACK_AVATAR, 0] }) }] },
              ]}
            >
              <Avatar row={me} size={TRACK_AVATAR - 8} radius={18} ring={{ width: 4, color: '#FFFFFF' }} />
            </Animated.View>
          </View>
        ) : (
          <View {...hidden} style={styles.staticAvatar}>
            <Avatar row={me} size={TRACK_AVATAR - 8} radius={18} ring={{ width: 4, color: '#FFFFFF' }} />
          </View>
        )}

        <View style={[styles.climbText, showTrack && styles.climbTextSpread]}>
          <View>
            <Text style={styles.youFinished}>You finished</Text>
            <RollingPlace place={place} digitValues={values.digits} fontSize={placeFontSize} color="#FFFFFF" />
            <Text style={styles.climbXp}>{xpLine(results)}</Text>
            {showTrack && gained ? (
              <Animated.View style={[styles.sticker, popStyle(values.sticker)]}>
                <Text style={styles.stickerText}>{climbStickerLabel(gained)}</Text>
              </Animated.View>
            ) : null}
          </View>
          {showTrack && results.previousPlace ? (
            <View>
              <Text style={styles.previousPlace}>
                {formatCount(results.previousPlace)}
                <Text style={styles.previousSuffix}>{ordinalSuffix(results.previousPlace)}</Text>
              </Text>
              <Text style={styles.previousLabel}>the week before</Text>
            </View>
          ) : null}
        </View>
      </Animated.View>

      {top.length > 0 ? (
        <Animated.View style={[styles.whiteCard, { boxShadow: `0px 4px 0px ${CARD_EDGE}` }, riseStyle(values.topCard)]}>
          <Text style={styles.podiumLabel} accessibilityRole="header">FINAL TOP 3</Text>
          <MiniPodium top={top} steps={values.podium} markMe={false} />
        </Animated.View>
      ) : null}

      <View style={styles.bottom}>
        <Animated.View style={fadeStyle(values.zeroLine)}>
          <Text style={styles.zeroLine}>Everyone starts the new week at 0 XP</Text>
        </Animated.View>
        {button}
      </View>
    </>
  );

  const renderMedal = () => {
    const medal = MEDAL[medalPlace];
    return (
      <>
        <View style={styles.front}>{header}</View>
        <View style={styles.medalArea}>
          <Sunburst colour={medal.disc} value={values.sunburst} />
          {values.confetti ? <Confetti value={values.confetti} /> : null}
          <Medal place={medalPlace} stamp={values.medal} />
        </View>
        <View style={[styles.result, styles.front]} accessible accessibilityLabel={announcement}>
          <Animated.View style={riseStyle(values.result)}>
            <Text style={[styles.resultText, { color: medal.number }]}>{`You finished ${place}${ordinalSuffix(place)}`}</Text>
          </Animated.View>
          <Animated.View style={fadeStyle(values.resultXp)}>
            <Text style={[styles.resultXp, { color: medal.small }]}>{xpLine(results)}</Text>
          </Animated.View>
        </View>
        <Animated.View style={[styles.whiteCard, styles.front, { boxShadow: `0px 4px 0px ${medal.cardEdge}` }, riseStyle(values.topCard)]}>
          <MiniPodium top={top} steps={values.podium} markMe />
        </Animated.View>
        {wonPixelMode ? (
          <Animated.View style={[styles.pixelReward, styles.front, riseStyle(values.topCard)]} accessible accessibilityLabel="Pixel mode unlocked. Turn it on or off in Settings.">
            <Text style={styles.pixelRewardTitle}>🎮 Pixel mode unlocked!</Text>
            <Text style={styles.pixelRewardText}>Turn it on or off in Settings</Text>
          </Animated.View>
        ) : null}
        <View style={[styles.bottom, styles.front]}>{button}</View>
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <Background kind={kind} place={medalPlace} />
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 44, paddingBottom: insets.bottom + 40 }]}
        bounces={false}
      >
        {/* A tap anywhere outside the button jumps to the end of the sequence. */}
        <Pressable onPress={skip} accessible={false} style={[styles.column, { gap: kind === 'medal' ? 14 : 16 }]}>
          {kind === 'medal' ? renderMedal() : renderClimb()}
        </Pressable>
      </ScrollView>
    </View>
  );
}

function buildPlan(
  timeline: Timeline,
  { kind, place, showTrack, top }: { kind: 'climb' | 'medal'; place: number; showTrack: boolean; top: LeaderboardRow[] }
) {
  const pill = timeline.rise(0);
  const title = timeline.rise(80);
  const digitCount = formatCount(place).replace(/,/g, '').length;
  const places = top.map((row) => row.place);
  const podiumSteps = (start: number, order: number[]): PodiumSteps => {
    const steps: PodiumSteps = {};
    order.forEach((p, index) => {
      const barAt = start + index * 120;
      steps[p] = { bar: timeline.value(barAt, 560), avatar: timeline.value(barAt + 140, 480) };
    });
    // Columns that are empty still need values for the drawing code.
    [1, 2, 3].forEach((p) => {
      if (!steps[p]) steps[p] = { bar: new Animated.Value(1), avatar: new Animated.Value(1) };
    });
    return steps;
  };

  if (kind === 'climb') {
    const card = timeline.value(250, 480);
    const climb = showTrack ? timeline.value(550, 1200) : new Animated.Value(1);
    const digits = Array.from({ length: digitCount }, (_, i) => timeline.value(600 + 110 * i, 1200, EASE_OUT));
    const sticker = showTrack ? timeline.value(1800, 480) : new Animated.Value(1);
    const topAt = showTrack ? 2000 : 1800;
    const topCard = timeline.rise(topAt);
    // Third, then second, then first.
    const podium = podiumSteps(topAt + 150, [3, 2, 1].filter((p) => places.includes(p)));
    const zeroLine = timeline.fade(topAt + 700);
    const buttonAt = topAt + 770;
    const button = timeline.rise(buttonAt);
    return {
      timeline,
      values: { pill, title, card, climb, digits, sticker, topCard, podium, zeroLine, button, sunburst: null as never, medal: null as never, confetti: null as Animated.Value | null, result: null as never, resultXp: null as never },
      settleAt: 600 + 110 * (digitCount - 1) + 1200,
      buttonAt,
    };
  }

  const sunburst = timeline.value(350, 2200, EASE_OUT);
  const medal = timeline.value(450, 480);
  const confetti = place === 1 ? timeline.value(780, 950, Easing.out(Easing.quad)) : null;
  const result = timeline.rise(900);
  const resultXp = timeline.fade(1050);
  const topCard = timeline.rise(1400);
  // The student's own column grows last.
  const order = [3, 2, 1].filter((p) => places.includes(p) && p !== place);
  if (places.includes(place)) order.push(place);
  const podium = podiumSteps(1550, order);
  const buttonAt = 2480;
  const button = timeline.rise(buttonAt);
  return {
    timeline,
    values: { pill, title, card: null as never, climb: null as never, digits: [] as Animated.Value[], sticker: null as never, topCard, podium, zeroLine: null as never, button, sunburst, medal, confetti, result, resultXp },
    settleAt: 450 + 480,
    buttonAt,
  };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#EFF4FD' },
  scrollContent: { flexGrow: 1, paddingHorizontal: 20 },
  column: { flexGrow: 1, width: '100%', maxWidth: 440, alignSelf: 'center' },

  header: { alignItems: 'center', gap: 10 },
  pill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    boxShadow: `0px 2px 0px ${CARD_EDGE}`,
  },
  pillText: { color: BLUE, fontSize: 13, fontWeight: '900', letterSpacing: 0.78 },
  title: { fontSize: 32, fontWeight: '900', textAlign: 'center' },

  climbCard: {
    backgroundColor: '#11568E',
    borderRadius: 28,
    overflow: 'hidden',
    padding: CLIMB_CARD_PADDING,
    flexDirection: 'row',
    gap: 18,
    boxShadow: '0px 4px 0px #0A3557',
    marginBottom: 4,
  },
  track: { width: TRACK_AVATAR, height: TRACK_HEIGHT, alignItems: 'center' },
  trackLine: {
    position: 'absolute',
    top: TRACK_AVATAR / 2,
    bottom: 10,
    width: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  trackDot: { position: 'absolute', bottom: 0, width: 20, height: 20, borderRadius: 10, backgroundColor: '#CFE3F7' },
  trackAvatar: { position: 'absolute', top: 0 },
  staticAvatar: { width: TRACK_AVATAR, alignItems: 'center' },
  climbText: { flex: 1, minWidth: 0 },
  climbTextSpread: { justifyContent: 'space-between' },
  youFinished: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  placeRow: { flexDirection: 'row', alignItems: 'flex-start' },
  place: { fontWeight: '900' },
  placeSuffix: { fontWeight: '900', marginLeft: 2, marginTop: 6 },
  climbXp: { color: '#CFE3F7', fontSize: 15, fontWeight: '700' },
  sticker: {
    alignSelf: 'flex-start',
    marginTop: 12,
    backgroundColor: STICKER.fill,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    boxShadow: `0px 3px 0px ${STICKER.edge}`,
    transform: [{ rotate: '-3deg' }],
  },
  stickerText: { color: STICKER.text, fontSize: 15, fontWeight: '900' },
  previousPlace: { color: '#CFE3F7', fontSize: 22, fontWeight: '900' },
  previousSuffix: { fontSize: 14 },
  previousLabel: { color: '#CFE3F7', fontSize: 13, fontWeight: '700' },

  whiteCard: { backgroundColor: '#FFFFFF', borderRadius: 28, padding: 18, marginBottom: 4 },
  podiumLabel: { color: MUTED, fontSize: 13, fontWeight: '900', letterSpacing: 0.78, marginBottom: 12 },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  podiumColumn: { flex: 1, minWidth: 0, justifyContent: 'flex-end' },
  podiumTop: { alignItems: 'center', gap: 6, paddingBottom: 8 },
  podiumName: { color: INK, fontSize: 14, fontWeight: '800', maxWidth: '100%' },
  youPill: { backgroundColor: BLUE, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  youPillText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
  podiumBar: {
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    overflow: 'hidden',
  },
  podiumPlace: { fontSize: 20, fontWeight: '900', lineHeight: 24 },
  podiumXp: { fontSize: 12, fontWeight: '800' },

  initialAvatar: { alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#FFFFFF', fontWeight: '900' },

  front: { zIndex: 1 },
  medalArea: { height: 176, alignItems: 'center', paddingTop: MEDAL_TOP },
  sunburst: { position: 'absolute', width: 360, height: 360, top: MEDAL_CENTRE - 180, alignSelf: 'center' },
  // The tails start halfway down the medal, behind it, and hang below it.
  ribbons: { position: 'absolute', top: MEDAL_SIZE / 2, width: RIBBON_BOX, height: RIBBON_BOX, alignSelf: 'center' },
  medalDisc: {
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalInnerRing: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 62, borderWidth: 7 },
  medalNumber: { fontSize: 62, fontWeight: '900', lineHeight: 70 },
  confettiOrigin: { position: 'absolute', top: MEDAL_CENTRE, left: '50%', width: 0, height: 0 },
  confettiPiece: { position: 'absolute', borderRadius: 2 },

  result: { alignItems: 'center', gap: 4 },
  resultText: { fontSize: 30, fontWeight: '900', textAlign: 'center' },
  resultXp: { fontSize: 15, fontWeight: '800', textAlign: 'center' },

  bottom: { marginTop: 'auto', gap: 12, paddingTop: 8 },
  zeroLine: { color: '#475569', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  pixelReward: { alignSelf: 'stretch', alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, backgroundColor: '#1E1B4B', boxShadow: '0px 4px 0px #0F0C2E' },
  pixelRewardTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  pixelRewardText: { color: '#C7D2FE', fontSize: 13, fontWeight: '700' },
  button: {
    height: 56,
    borderRadius: 18,
    backgroundColor: BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
});
