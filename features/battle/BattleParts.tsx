// The pieces the battle screens are built from, in the coral of the Battle tile on Challenges: chunky
// buttons, the code as five tiles (to read out or to type), the guest's drawn name, a player row and the
// countdowns. Players show their avatar: an account's own, a guest's drawn one.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Text from '../shared/ThemedText';
import useReducedMotion from '../shared/useReducedMotion';
import { triggerSelectionHaptic } from '../shared/haptics';
import { useTheme } from '../settings/ThemeContext';
import AccountAvatar from '../account/AccountAvatar';
import { BATTLE_CODE_LENGTH, formatBattleTime, formatCountdown, secondsUntil, type BattlePlayer } from './battleLogic';
import { randomGuestIdentity, type GuestIdentity } from './guestIdentity';

export const BATTLE_CORAL = {
  fill: '#FF8F70',
  // Buttons: white text on this passes contrast (4.5:1); the paler fill does not.
  button: '#D9603F',
  edge: '#B5482A',
  soft: '#FFEDE6',
  softDark: '#3A221A',
  ink: '#B5482A',
  inkDark: '#FFA48A',
};

export const useBattleInk = () => {
  const { isDarkMode } = useTheme();
  return {
    ink: isDarkMode ? BATTLE_CORAL.inkDark : BATTLE_CORAL.ink,
    soft: isDarkMode ? BATTLE_CORAL.softDark : BATTLE_CORAL.soft,
  };
};


export function ChunkyButton({
  label,
  onPress,
  icon,
  disabled = false,
  variant = 'primary',
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  icon?: keyof typeof MaterialIcons.glyphMap;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const primary = variant === 'primary';
  const fill = primary ? BATTLE_CORAL.button : colors.card;
  const edge = primary ? BATTLE_CORAL.edge : colors.border;
  const textColour = primary ? '#FFFFFF' : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: fill,
          borderColor: primary ? fill : colors.border,
          boxShadow: pressed && !disabled ? `0px 1px 0px ${edge}` : `0px 4px 0px ${edge}`,
          transform: [{ translateY: pressed && !disabled && !reducedMotion ? 3 : 0 }],
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      {icon ? <MaterialIcons name={icon} size={20} color={textColour} /> : null}
      <Text style={[styles.buttonText, { color: textColour }]}>{label}</Text>
    </Pressable>
  );
}

// The code in five tiles, for the starter to show the class.
export function CodeTiles({ code }: { code: string }) {
  const { colors } = useTheme();
  const { ink } = useBattleInk();
  return (
    <View style={styles.tiles} accessible accessibilityLabel={`Code ${code.split('').join(' ')}`}>
      {code.split('').map((char, index) => (
        <View key={index} style={[styles.tile, { backgroundColor: colors.card, boxShadow: `0px 4px 0px ${BATTLE_CORAL.fill}` }]}>
          <Text style={[styles.tileChar, { color: ink }]} selectable>{char}</Text>
        </View>
      ))}
    </View>
  );
}

// Typing the code: five tiles over an invisible text field, so a tap anywhere opens the keyboard and a
// pasted code fills them all.
export function CodeInput({ value, onChange, onSubmit }: { value: string; onChange: (value: string) => void; onSubmit: () => void }) {
  const { colors } = useTheme();
  const { ink } = useBattleInk();
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const activeIndex = Math.min(value.length, BATTLE_CODE_LENGTH - 1);
  return (
    <View style={styles.tiles}>
      {Array.from({ length: BATTLE_CODE_LENGTH }, (_, index) => {
        const char = value[index];
        const active = focused && index === activeIndex;
        return (
          <View
            key={index}
            style={[
              styles.tile,
              {
                backgroundColor: colors.card,
                borderColor: active ? ink : char ? BATTLE_CORAL.fill : colors.border,
                boxShadow: `0px 4px 0px ${char ? BATTLE_CORAL.fill : colors.border}`,
              },
            ]}
            pointerEvents="none"
          >
            <Text style={[styles.tileChar, { color: char ? ink : colors.secondaryText }]}>{char ?? (active ? '|' : '')}</Text>
          </View>
        );
      })}
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        caretHidden
        maxLength={8}
        style={styles.hiddenInput}
        accessibilityLabel="Battle code"
        returnKeyType="go"
        onSubmitEditing={onSubmit}
      />
    </View>
  );
}

// A guest's name and avatar, drawn for them; the dice draws others with a short spin.
export function GuestNameCard({ identity, onChange }: { identity: GuestIdentity; onChange: (identity: GuestIdentity) => void }) {
  const { colors } = useTheme();
  const { ink, soft } = useBattleInk();
  const reducedMotion = useReducedMotion();
  const [spinning, setSpinning] = useState(false);
  const pop = useRef(new Animated.Value(1)).current;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  const draw = () => {
    if (spinning) return;
    triggerSelectionHaptic();
    if (reducedMotion) {
      onChange(randomGuestIdentity(identity));
      return;
    }
    setSpinning(true);
    let shown = identity;
    let turns = 0;
    timerRef.current = setInterval(() => {
      turns += 1;
      shown = randomGuestIdentity(shown);
      onChange(shown);
      if (turns >= 7) {
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = null;
        setSpinning(false);
        pop.setValue(0.85);
        Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
      }
    }, 55);
  };

  return (
    <View style={[styles.guestCard, { backgroundColor: soft }]}>
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <AccountAvatar avatarId={identity.avatarId} colorId={identity.colorId} size={52} />
      </Animated.View>
      <View style={styles.guestCopy}>
        <Text style={[styles.guestLabel, { color: colors.secondaryText }]}>You play as</Text>
        <Animated.View style={{ transform: [{ scale: pop }] }}>
          <Text style={[styles.guestName, { color: ink }]} numberOfLines={2} accessibilityLiveRegion="polite">{identity.name}</Text>
        </Animated.View>
      </View>
      <Pressable
        onPress={draw}
        style={({ pressed }) => [styles.dice, { backgroundColor: colors.card, borderColor: colors.border, transform: [{ scale: pressed ? 0.92 : 1 }] }]}
        accessibilityRole="button"
        accessibilityLabel="Draw another name and avatar"
        hitSlop={6}
      >
        <MaterialIcons name="casino" size={26} color={ink} />
      </Pressable>
    </View>
  );
}

export function PlayerRow({ player, place }: { player: BattlePlayer; place: number | null }) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.row, player.isMe && { backgroundColor: colors.primarySoft }]}
      accessible
      accessibilityLabel={player.finished
        ? `${place}. ${player.name}${player.isMe ? ' (you)' : ''}, ${formatBattleTime(player.scoreMs ?? 0)}`
        : `${player.name}${player.isMe ? ' (you)' : ''}, still playing`}
    >
      <Text style={[styles.place, { color: colors.secondaryText }]}>{place ? `${place}` : ''}</Text>
      <AccountAvatar avatarId={player.avatarId} colorId={player.colorId} size={38} />
      <View style={styles.rowCopy}>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
          {player.name}{player.isMe ? ' (you)' : ''}
        </Text>
        {player.isGuest ? <Text style={[styles.guestTag, { color: colors.secondaryText }]}>guest</Text> : null}
      </View>
      {player.finished ? (
        <View style={styles.scoreBox}>
          <Text style={[styles.score, { color: colors.text }]}>{formatBattleTime(player.scoreMs ?? 0)}</Text>
          <Text style={[styles.scoreDetail, { color: colors.secondaryText }]}>
            {formatBattleTime(player.timeMs ?? 0)} + {player.mistakes ?? 0} wrong
          </Text>
        </View>
      ) : (
        <View style={styles.playingPill}>
          <View style={[styles.playingDot, { backgroundColor: BATTLE_CORAL.fill }]} />
          <Text style={[styles.scoreDetail, { color: colors.secondaryText }]}>playing</Text>
        </View>
      )}
    </View>
  );
}

// Seconds left, refreshed every second while shown.
export const useSecondsLeft = (serverTime: number, clockOffsetMs: number) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return secondsUntil(serverTime, clockOffsetMs, now);
};

// "Open for 4:12" as a pill; turns red in the last minute when urgent is set.
export function CountdownPill({
  serverTime,
  clockOffsetMs,
  label,
  closedLabel = 'Closed',
  urgent = false,
  icon = 'schedule',
}: {
  serverTime: number;
  clockOffsetMs: number;
  label: string;
  closedLabel?: string;
  urgent?: boolean;
  icon?: keyof typeof MaterialIcons.glyphMap;
}) {
  const { colors, isDarkMode } = useTheme();
  const seconds = useSecondsLeft(serverTime, clockOffsetMs);
  const hurry = urgent && seconds <= 60;
  const background = hurry ? (isDarkMode ? '#4A1D1D' : '#FDE2E2') : colors.card;
  const colour = hurry ? (isDarkMode ? '#FF9B9B' : '#B42318') : colors.secondaryText;
  return (
    <View style={[styles.pill, { backgroundColor: background, borderColor: hurry ? colour : colors.border }]}>
      <MaterialIcons name={icon} size={16} color={colour} />
      <Text style={[styles.pillText, { color: colour }]} accessibilityLiveRegion="polite">
        {seconds > 0 ? `${label} ${formatCountdown(seconds)}` : closedLabel}
      </Text>
    </View>
  );
}

export function InfoPill({ icon, children }: { icon: keyof typeof MaterialIcons.glyphMap; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <MaterialIcons name={icon} size={16} color={colors.secondaryText} />
      <Text style={[styles.pillText, { color: colors.secondaryText }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 18,
    marginBottom: 4,
  },
  buttonText: { fontSize: 17, fontWeight: '900' },
  tiles: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 4 },
  tile: {
    flex: 1,
    maxWidth: 58,
    aspectRatio: 0.82,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  tileChar: { fontSize: 30, fontWeight: '900' },
  hiddenInput: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.02, color: 'transparent', fontSize: 1 },
  guestCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12 },
  guestCopy: { flex: 1, minWidth: 0 },
  guestLabel: { fontSize: 13, fontWeight: '700' },
  guestName: { fontSize: 20, lineHeight: 24, fontWeight: '900' },
  dice: { width: 48, height: 48, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 14 },
  place: { width: 18, fontSize: 15, fontWeight: '800', textAlign: 'center' },
  rowCopy: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '800' },
  guestTag: { fontSize: 12, fontWeight: '600' },
  scoreBox: { alignItems: 'flex-end' },
  score: { fontSize: 16, fontWeight: '900' },
  scoreDetail: { fontSize: 12, fontWeight: '600' },
  playingPill: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  playingDot: { width: 8, height: 8, borderRadius: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  pillText: { fontSize: 14, fontWeight: '800' },
});
