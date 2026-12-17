import React from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Text from '../shared/ThemedText';
import { useTheme } from '../settings/ThemeContext';
import AccountAvatar from '../account/AccountAvatar';
import {
  avatarColourFor,
  initialOf,
  MEDAL_COLOURS,
  ordinal,
  PODIUM_BAR_HEIGHTS,
  rowLabel,
  rowLevel,
  SMALL_GAP_XP,
  type LeaderboardRow,
  type NewXpChip,
  type Nudge,
} from './leaderboardLogic';

// The drawing half of the Leaderboard screen (design option 2a). Every animation is short and
// springy, plays once when the board opens and never loops. When `animate` is false (the student
// asked for fewer animations) every part is drawn in its final state straight away.

const SPRING = Easing.bezier(0.34, 1.56, 0.64, 1);
const ROW_HEIGHT = 48;
const ROW_GAP = 6;
const ROW_STEP = ROW_HEIGHT + ROW_GAP;
const ROW_RISE = 12;

// Timeline, in ms from the moment the board is drawn.
const PODIUM_STEP = 120;
const ROWS_START = 360;
const ROW_STAGGER = 45;
const CHIP_HOLD = 1100;

const ME_BLUE = '#1A7FD4';
const ME_EDGE = '#13609F';

export const useBoardColors = () => {
  const { colors, isDarkMode } = useTheme();
  return {
    isDarkMode,
    card: colors.card,
    text: colors.text,
    muted: isDarkMode ? colors.secondaryText : '#64748B',
    rowBackground: isDarkMode ? '#2A3140' : '#F8FAFC',
    shadow: isDarkMode ? '#2C3340' : '#DCE3EE',
    nudgeBackground: isDarkMode ? '#2E2850' : '#F3EFFE',
    nudgeText: isDarkMode ? '#D9CFFF' : '#4A3699',
  };
};

const useAnimatedValue = (initial: number) => {
  const ref = React.useRef<Animated.Value | null>(null);
  if (!ref.current) ref.current = new Animated.Value(initial);
  return ref.current;
};

const clamped = (value: Animated.Value) =>
  value.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });

// How long the opening animation takes, so cards that follow it (the nudge) can wait for it.
export const boardSettledAfter = (nearYouCount: number) => ROWS_START + ROW_STAGGER * nearYouCount + 420;

export function CountUp({
  value,
  animate,
  delay = 0,
  style,
}: {
  value: number;
  animate: boolean;
  delay?: number;
  style?: React.ComponentProps<typeof Text>['style'];
}) {
  const [shown, setShown] = React.useState(animate ? 0 : value);

  React.useEffect(() => {
    if (!animate) {
      setShown(value);
      return;
    }

    const progress = new Animated.Value(0);
    const id = progress.addListener(({ value: p }) => setShown(Math.round(value * p)));
    Animated.timing(progress, {
      toValue: 1,
      duration: 650,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => setShown(value));

    return () => {
      progress.removeListener(id);
      progress.stopAnimation();
    };
    // Runs once per drawn board; the board is remounted when its data changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <Text style={style}>{shown} XP</Text>;
}

// "+40 XP · Grammar": appears above the student's number, then floats up and fades out.
export function XpChip({ chip, animate, delay }: { chip: NewXpChip; animate: boolean; delay: number }) {
  const opacity = useAnimatedValue(0);
  const lift = useAnimatedValue(6);

  React.useEffect(() => {
    if (!animate) return;
    const animation = Animated.sequence([
      Animated.delay(delay),
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(lift, { toValue: 0, duration: 180, easing: SPRING, useNativeDriver: true }),
      ]),
      Animated.delay(CHIP_HOLD),
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 520, useNativeDriver: true }),
        Animated.timing(lift, { toValue: -20, duration: 520, useNativeDriver: true }),
      ]),
    ]);
    animation.start();
    return () => animation.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!animate) return null;

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.chip, { opacity, transform: [{ translateY: lift }] }]}
    >
      <Text style={styles.chipText} numberOfLines={1}>{`+${chip.amount} XP · ${chip.label}`}</Text>
    </Animated.View>
  );
}

// "Lv 12" beside a name. Nothing when the server did not send the student's total XP.
function LevelPill({ row, onBlue = false }: { row: LeaderboardRow; onBlue?: boolean }) {
  const colors = useBoardColors();
  const level = rowLevel(row);
  if (!level) return null;
  return (
    <View
      style={[
        styles.levelPill,
        { backgroundColor: onBlue ? 'rgba(255,255,255,0.22)' : colors.nudgeBackground },
      ]}
    >
      <Text style={[styles.levelText, { color: onBlue ? '#FFFFFF' : colors.nudgeText }]} numberOfLines={1}>
        {`Lv ${level}`}
      </Text>
    </View>
  );
}

function Avatar({ row, size, ring }: { row: LeaderboardRow; size: number; ring?: string }) {
  // The picture the student chose. One whose choice has not reached the server yet gets their initial.
  if (row.avatarId) {
    return (
      <AccountAvatar
        avatarId={row.avatarId}
        colorId={row.colorId}
        size={size}
        style={ring ? { borderWidth: 3, borderColor: ring } : undefined}
      />
    );
  }

  const colour = avatarColourFor(row.key);
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size >= 44 ? 14 : 11,
          backgroundColor: colour.fill,
        },
        ring ? { borderWidth: 3, borderColor: ring } : null,
      ]}
    >
      <Text style={[styles.avatarInitial, { fontSize: size >= 44 ? 20 : 16 }]}>{initialOf(row.name)}</Text>
    </View>
  );
}

type PodiumColumnProps = {
  row: LeaderboardRow;
  // 0 for the third place bar, 1 for second, 2 for first: the order they grow in.
  growOrder: number;
  animate: boolean;
  chip: NewXpChip | null;
  chipDelay: number;
};

export function PodiumColumn({ row, growOrder, animate, chip, chipDelay }: PodiumColumnProps) {
  const colors = useBoardColors();
  const medal = MEDAL_COLOURS[Math.min(Math.max(row.place, 1), 3) as 1 | 2 | 3];
  const grow = useAnimatedValue(animate ? 0 : 1);
  const enter = useAnimatedValue(animate ? 0 : 1);
  const barHeight = PODIUM_BAR_HEIGHTS[Math.min(row.place, 3) - 1];

  React.useEffect(() => {
    if (!animate) return;
    const delay = growOrder * PODIUM_STEP;
    const animation = Animated.parallel([
      Animated.timing(grow, { toValue: 1, duration: 520, delay, easing: SPRING, useNativeDriver: false }),
      Animated.timing(enter, { toValue: 1, duration: 420, delay, easing: SPRING, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.podiumColumn} accessible accessibilityLabel={rowLabel(row)}>
      <Animated.View
        style={[
          styles.podiumTop,
          {
            opacity: clamped(enter),
            transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
          },
        ]}
      >
        <Avatar row={row} size={44} ring={row.me ? ME_BLUE : undefined} />
        <Text style={[styles.podiumName, { color: colors.text }]} numberOfLines={1}>
          {row.me ? 'You' : row.name}
        </Text>
        <LevelPill row={row} />
      </Animated.View>
      <Animated.View
        style={[
          styles.podiumBar,
          {
            height: grow.interpolate({ inputRange: [0, 1], outputRange: [0, barHeight] }),
            backgroundColor: medal.fill,
            boxShadow: `0px 4px 0px ${medal.edge}`,
          },
        ]}
      >
        <Text style={[styles.podiumPlace, { color: medal.ink }]}>{row.place}</Text>
        <CountUp value={row.xp} animate={animate} delay={growOrder * PODIUM_STEP} style={[styles.podiumXp, { color: medal.ink }]} />
      </Animated.View>
      {row.me && chip ? (
        <View style={styles.podiumChipAnchor} pointerEvents="none">
          <XpChip chip={chip} animate={animate} delay={chipDelay} />
        </View>
      ) : null}
    </View>
  );
}

type NearYouListProps = {
  rows: LeaderboardRow[];
  // The row the student just moved above, when the "passing" animation should play.
  passedRow: LeaderboardRow | null;
  chip: NewXpChip | null;
  animate: boolean;
  // Called when the swap starts, so the screen can announce the new place.
  onSwapStart?: () => void;
};

export function NearYouList({ rows, passedRow, chip, animate, onSwapStart }: NearYouListProps) {
  const colors = useBoardColors();
  const willSwap = animate && !!passedRow;
  const meIndex = rows.findIndex((row) => row.me);
  const passedIndex = passedRow ? rows.findIndex((row) => row.key === passedRow.key) : -1;
  const [swapped, setSwapped] = React.useState(!willSwap);
  const scale = useAnimatedValue(1);

  // Where each row starts: for the passing animation the student begins one row lower and the
  // person they passed one row higher, then the two swap.
  const rowAnimations = React.useRef(
    rows.map((_row, index) => {
      let start = index;
      if (willSwap && meIndex >= 0 && passedIndex >= 0) {
        if (index === meIndex) start = passedIndex;
        else if (index === passedIndex) start = meIndex;
      }
      return { position: new Animated.Value(start), enter: new Animated.Value(animate ? 0 : 1) };
    })
  ).current;

  const chipStart = ROWS_START + ROW_STAGGER * rows.length + 300;
  const swapStart = chipStart + (chip && animate ? 700 : 0);

  React.useEffect(() => {
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const running: Animated.CompositeAnimation[] = [];

    if (animate) {
      rows.forEach((_, index) => {
        const animation = Animated.timing(rowAnimations[index].enter, {
          toValue: 1,
          duration: 420,
          delay: ROWS_START + ROW_STAGGER * index,
          easing: SPRING,
          useNativeDriver: true,
        });
        running.push(animation);
        animation.start();
      });

      if (chip) {
        const pulse = Animated.sequence([
          Animated.delay(chipStart),
          Animated.spring(scale, { toValue: 1.05, friction: 5, tension: 160, useNativeDriver: true }),
          Animated.delay(CHIP_HOLD),
          Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
        ]);
        running.push(pulse);
        pulse.start();
      }

      if (willSwap) {
        timers.push(
          setTimeout(() => {
            onSwapStart?.();
            const swap = Animated.parallel([
              Animated.timing(rowAnimations[meIndex].position, { toValue: meIndex, duration: 560, easing: SPRING, useNativeDriver: true }),
              Animated.timing(rowAnimations[passedIndex].position, { toValue: passedIndex, duration: 560, easing: SPRING, useNativeDriver: true }),
            ]);
            running.push(swap);
            swap.start();
            timers.push(setTimeout(() => setSwapped(true), 280));
          }, swapStart)
        );
      }
    }

    return () => {
      timers.forEach(clearTimeout);
      running.forEach((animation) => animation.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const height = rows.length * ROW_HEIGHT + Math.max(0, rows.length - 1) * ROW_GAP + 6;

  return (
    <View style={{ height, zIndex: 2 }}>
      {rows.map((row, index) => {
        const { position, enter } = rowAnimations[index];
        const isMe = row.me;
        // Until the swap is half done the two rows still show each other's place number.
        let displayPlace = row.place;
        if (!swapped && willSwap) {
          if (index === meIndex) displayPlace = row.place + 1;
          else if (index === passedIndex) displayPlace = row.place - 1;
        }

        return (
          <Animated.View
            key={row.key}
            accessible
            accessibilityLabel={rowLabel(row)}
            style={[
              styles.row,
              isMe
                ? { backgroundColor: ME_BLUE, boxShadow: `0px 4px 0px ${ME_EDGE}`, zIndex: 3 }
                : { backgroundColor: colors.rowBackground },
              {
                opacity: clamped(enter),
                transform: [
                  {
                    translateY: Animated.add(
                      position.interpolate({ inputRange: [0, 1], outputRange: [0, ROW_STEP] }),
                      enter.interpolate({ inputRange: [0, 1], outputRange: [ROW_RISE, 0] })
                    ),
                  },
                  { scale: isMe ? scale : 1 },
                ],
              },
            ]}
          >
            <Text style={[styles.rowPlace, { color: isMe ? '#FFFFFF' : colors.muted }]}>{ordinal(displayPlace)}</Text>
            <Avatar row={row} size={36} ring={isMe ? '#FFFFFF' : undefined} />
            <View style={styles.rowNameWrap}>
              <Text style={[styles.rowName, { color: isMe ? '#FFFFFF' : colors.text }]} numberOfLines={1}>
                {isMe ? 'You' : row.name}
              </Text>
              <LevelPill row={row} onBlue={isMe} />
            </View>
            <View style={styles.rowXpWrap}>
              <CountUp
                value={row.xp}
                animate={animate}
                delay={ROWS_START + ROW_STAGGER * index}
                style={[styles.rowXp, { color: isMe ? '#FFFFFF' : colors.text }]}
              />
              {isMe && chip ? (
                <View style={styles.rowChipAnchor} pointerEvents="none">
                  <XpChip chip={chip} animate={animate} delay={chipStart} />
                </View>
              ) : null}
            </View>
          </Animated.View>
        );
      })}
    </View>
  );
}

type NudgeCardProps = {
  nudge: Nudge;
  animate: boolean;
  delay: number;
};

export function NudgeCard({ nudge, animate, delay }: NudgeCardProps) {
  const colors = useBoardColors();
  const enter = useAnimatedValue(animate ? 0 : 1);
  const tilt = useAnimatedValue(0);
  const smallGap = nudge.gap <= SMALL_GAP_XP;

  React.useEffect(() => {
    if (!animate) return;
    const fade = Animated.timing(enter, { toValue: 1, duration: 420, delay, easing: SPRING, useNativeDriver: true });
    const wiggle = Animated.sequence([
      Animated.delay(delay + 300),
      Animated.timing(tilt, { toValue: -14, duration: 90, useNativeDriver: true }),
      Animated.timing(tilt, { toValue: 12, duration: 110, useNativeDriver: true }),
      Animated.timing(tilt, { toValue: -6, duration: 90, useNativeDriver: true }),
      Animated.timing(tilt, { toValue: 0, duration: 90, useNativeDriver: true }),
    ]);
    fade.start();
    if (smallGap) wiggle.start();
    return () => {
      fade.stop();
      wiggle.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const message =
    nudge.gap > 0 ? `Only ${nudge.gap} XP behind ${nudge.name}` : `Level on XP with ${nudge.name}`;

  return (
    <Animated.View
      accessible
      accessibilityLabel={message}
      style={[
        styles.nudge,
        {
          backgroundColor: colors.nudgeBackground,
          opacity: clamped(enter),
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        },
      ]}
    >
      <Animated.View
        style={[
          styles.nudgeStar,
          { transform: [{ rotate: tilt.interpolate({ inputRange: [-20, 20], outputRange: ['-20deg', '20deg'] }) }] },
        ]}
      >
        <Text style={styles.nudgeStarGlyph}>★</Text>
      </Animated.View>
      <Text style={[styles.nudgeText, { color: colors.nudgeText }]}>{message}</Text>
    </Animated.View>
  );
}

// The "top 20" under the card: plain rows, no animation. The student's own row is highlighted, and shown under the list
// when they are further down.
export function TopList({ rows, meBelow }: { rows: LeaderboardRow[]; meBelow: LeaderboardRow | null }) {
  const colors = useBoardColors();

  const renderRow = (row: LeaderboardRow) => (
    <View
      key={row.key}
      accessible
      accessibilityLabel={rowLabel(row)}
      style={[
        styles.topRow,
        row.me
          ? { backgroundColor: ME_BLUE, boxShadow: `0px 4px 0px ${ME_EDGE}` }
          : { backgroundColor: colors.rowBackground },
      ]}
    >
      <Text style={[styles.rowPlace, { color: row.me ? '#FFFFFF' : colors.muted }]}>{ordinal(row.place)}</Text>
      <Avatar row={row} size={36} ring={row.me ? '#FFFFFF' : undefined} />
      <View style={styles.rowNameWrap}>
        <Text style={[styles.rowName, { color: row.me ? '#FFFFFF' : colors.text }]} numberOfLines={1}>
          {row.me ? 'You' : row.name}
        </Text>
        <LevelPill row={row} onBlue={row.me} />
      </View>
      <Text style={[styles.rowXp, { color: row.me ? '#FFFFFF' : colors.text }]}>{`${row.xp} XP`}</Text>
    </View>
  );

  return (
    <View>
      {rows.map(renderRow)}
      {meBelow ? (
        <>
          <Text style={[styles.topGap, { color: colors.muted }]} accessibilityElementsHidden importantForAccessibility="no">•••</Text>
          {renderRow(meBelow)}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: {
    height: ROW_HEIGHT,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 10,
    marginBottom: ROW_GAP,
  },
  topGap: { textAlign: 'center', fontSize: 16, fontWeight: '900', letterSpacing: 4, marginVertical: 2 },

  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { color: '#FFFFFF', fontWeight: '900' },

  podiumColumn: { flex: 1, minWidth: 0, justifyContent: 'flex-end', alignItems: 'stretch' },
  podiumTop: { alignItems: 'center', gap: 6, paddingBottom: 8 },
  podiumName: { fontSize: 14, fontWeight: '800', maxWidth: '100%' },
  podiumBar: {
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 4,
  },
  podiumPlace: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', lineHeight: 26 },
  podiumXp: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  podiumChipAnchor: { position: 'absolute', top: -4, left: 0, right: 0, alignItems: 'center' },

  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: ROW_HEIGHT,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 10,
  },
  rowPlace: { width: 40, fontSize: 14, fontWeight: '900' },
  rowNameWrap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowName: { flexShrink: 1, minWidth: 0, fontSize: 15, fontWeight: '800' },
  levelPill: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, flexShrink: 0 },
  levelText: { fontSize: 11, fontWeight: '900' },
  rowXpWrap: { alignItems: 'flex-end' },
  rowXp: { fontSize: 14, fontWeight: '800' },
  rowChipAnchor: { position: 'absolute', right: 0, bottom: '100%', width: 180, alignItems: 'flex-end', marginBottom: 2 },

  chip: {
    backgroundColor: '#FFE27A',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    boxShadow: '0px 2px 0px #E2B93B',
  },
  chipText: { color: '#5B4300', fontSize: 12, fontWeight: '900' },

  nudge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginTop: 14,
  },
  nudgeStar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#8B6CF0',
    boxShadow: '0px 3px 0px #6A4FC9',
  },
  nudgeStarGlyph: { color: '#FFE27A', fontSize: 18, lineHeight: 22 },
  nudgeText: { flex: 1, fontSize: 15, fontWeight: '800' },
});

// Drawn while the board loads, the same size as the board, so nothing jumps when it arrives.
export function BoardPlaceholder({ rows = 3 }: { rows?: number }) {
  const board = useBoardColors();
  const block = board.rowBackground;
  return (
    <View accessible accessibilityLabel="Loading the leaderboard" accessibilityRole="progressbar">
      <View style={placeholderStyles.podium}>
        {[2, 1, 3].map((place) => (
          <View key={place} style={styles.podiumColumn}>
            <View style={styles.podiumTop}>
              <View style={[placeholderStyles.avatar, { backgroundColor: block }]} />
              <View style={[placeholderStyles.line, { backgroundColor: block }]} />
            </View>
            <View style={[styles.podiumBar, { height: PODIUM_BAR_HEIGHTS[place - 1], backgroundColor: block }]} />
          </View>
        ))}
      </View>
      {Array.from({ length: rows }, (_, index) => (
        <View key={index} style={[placeholderStyles.row, { backgroundColor: block }]} />
      ))}
    </View>
  );
}

const placeholderStyles = StyleSheet.create({
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, minHeight: 190, marginBottom: 20 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  line: { width: 56, height: 12, borderRadius: 6, marginBottom: 20 },
  row: { height: ROW_HEIGHT, borderRadius: 14, marginBottom: ROW_GAP },
});
