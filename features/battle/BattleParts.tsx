// The pieces the battle screens are built from, in the raspberry of the Battle panel on Challenges: chunky
// buttons, the code as five tiles (to read out or to type), the guest's drawn name, a player row and the
// countdowns. Players show their avatar: an account's own, a guest's drawn one.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useAudioPlayer } from 'expo-audio';
import { BEST_SUCCESS_SOUND, restartSoundEffect, SOUND_EFFECT_OPTIONS } from '../shared/soundEffects';
import Text from '../shared/ThemedText';
import useReducedMotion from '../shared/useReducedMotion';
import { triggerSelectionHaptic, triggerSuccessHaptic } from '../shared/haptics';
import { useTheme } from '../settings/ThemeContext';
import AccountAvatar from '../account/AccountAvatar';
import {
  BATTLE_CODE_LENGTH,
  BATTLE_GAMES,
  cleanBattleCode,
  isCompleteBattleCode,
  formatBattleTime,
  formatCountdown,
  secondsUntil,
  battleOverallPlaces,
  type BattleGameKind,
  type BattleLobbyPlayer,
  type BattleOverallRow,
  type BattlePlayer,
} from './battleLogic';
import { randomGuestIdentity, type GuestIdentity } from './guestIdentity';
import { readClipboardText } from '../shared/clipboard';

// Battle raspberry: a pink no other part of the app uses, clearly apart from the red of a wrong answer.
export const BATTLE_COLORS = {
  fill: '#E0457B',
  // Buttons and the Challenges band: white text on these passes contrast (4.5:1); the paler fill does not.
  button: '#C2306A',
  edge: '#9C1F52',
  soft: '#FDE4EE',
  softDark: '#3D1426',
  ink: '#A8245C',
  inkDark: '#F59BBE',
};

export const BATTLE_GAME_LOOK = {
  matching: { icon: 'route', light: '#0B7A67', dark: '#4FD8C0', fill: '#0F766E', edge: '#0A4F49' },
  writing: { icon: 'edit', light: '#9A5B00', dark: '#FFC94D', fill: '#C2510C', edge: '#8A3508' },
  grammar: { icon: 'spellcheck', light: '#1565B5', dark: '#74B6FF', fill: '#2563EB', edge: '#1D46B0' },
} as const;

export function GameDot({ game, size = 30 }: { game: BattleGameKind; size?: number }) {
  return (
    <View style={[styles.gameDot, { width: size, height: size, borderRadius: size / 2, backgroundColor: BATTLE_GAME_LOOK[game].fill }]}>
      <MaterialIcons name={BATTLE_GAME_LOOK[game].icon} size={Math.round(size * 0.55)} color="#FFFFFF" />
    </View>
  );
}

export function BattleBanner({
  title,
  line,
  icon = 'sword-cross',
  compact = false,
}: {
  title: string;
  line: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  compact?: boolean;
}) {
  return (
    <View style={[styles.banner, compact && styles.bannerCompact, { backgroundColor: BATTLE_COLORS.button, boxShadow: `0px 5px 0px ${BATTLE_COLORS.edge}` }]}>
      <View style={[styles.bannerBubble, styles.bannerBubbleBig]} />
      <View style={[styles.bannerBubble, styles.bannerBubbleSmall]} />
      <View style={[styles.bannerIcon, compact && styles.bannerIconCompact]}>
        <MaterialCommunityIcons name={icon} size={compact ? 26 : 36} color={BATTLE_COLORS.button} />
      </View>
      <View style={styles.bannerCopy}>
        <Text style={[styles.bannerTitle, compact && styles.bannerTitleCompact]} accessibilityRole="header">{title}</Text>
        <Text style={[styles.bannerLine, compact && styles.bannerLineCompact]}>{line}</Text>
      </View>
    </View>
  );
}

export function CodeEntryCard({
  value,
  onChange,
  onSubmit,
  onPasted,
  submitLabel = 'Join',
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onPasted: (code: string) => void;
  submitLabel?: string;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.codeCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.codeRow}>
        <Text style={[styles.codeCardTitle, { color: colors.text }]}>Got a code?</Text>
        <View style={styles.codeEntry}>
          <View style={styles.codeTiles}>
            <CodeInput value={value} onChange={onChange} onSubmit={onSubmit} small />
          </View>
          <PasteCodeButton onCode={onPasted} compact />
        </View>
      </View>
      {children}
      {value ? (
        <ChunkyButton label={submitLabel} icon="play-arrow" onPress={onSubmit} disabled={!isCompleteBattleCode(value)} />
      ) : null}
    </View>
  );
}

const PLACE_MEDALS: Record<number, { fill: string; ink: string }> = {
  1: { fill: '#F2B544', ink: '#3D2A00' },
  2: { fill: '#C3CDDA', ink: '#1F2937' },
  3: { fill: '#D98E5A', ink: '#3A1A06' },
};

function PlaceBadge({ place }: { place: number | null }) {
  const { colors } = useTheme();
  const medal = place != null ? PLACE_MEDALS[place] : undefined;
  if (!medal) {
    return <Text style={[styles.place, { color: colors.secondaryText }]}>{place ? `${place}` : ''}</Text>;
  }
  return (
    <View style={[styles.placeMedal, { backgroundColor: medal.fill }]}>
      <Text style={[styles.placeMedalText, { color: medal.ink }]}>{place}</Text>
    </View>
  );
}

export const useBattleInk = () => {
  const { isDarkMode } = useTheme();
  return {
    ink: isDarkMode ? BATTLE_COLORS.inkDark : BATTLE_COLORS.ink,
    soft: isDarkMode ? BATTLE_COLORS.softDark : BATTLE_COLORS.soft,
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
  const fill = primary ? BATTLE_COLORS.button : colors.card;
  const edge = primary ? BATTLE_COLORS.edge : colors.border;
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
        <View key={index} style={[styles.tile, { backgroundColor: colors.card, boxShadow: `0px 4px 0px ${BATTLE_COLORS.fill}` }]}>
          <Text style={[styles.tileChar, { color: ink }]} selectable>{char}</Text>
        </View>
      ))}
    </View>
  );
}

// Typing the code: five tiles over an invisible text field, so a tap anywhere opens the keyboard and a
// pasted code fills them all.
export function CodeInput({
  value,
  onChange,
  onSubmit,
  small = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  small?: boolean;
}) {
  const { colors } = useTheme();
  const { ink } = useBattleInk();
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const activeIndex = Math.min(value.length, BATTLE_CODE_LENGTH - 1);
  return (
    <View style={[styles.tiles, small && styles.tilesSmall]}>
      {Array.from({ length: BATTLE_CODE_LENGTH }, (_, index) => {
        const char = value[index];
        const active = focused && index === activeIndex;
        return (
          <View
            key={index}
            style={[
              styles.tile,
              small && styles.tileSmall,
              {
                backgroundColor: char ? colors.card : colors.background,
                borderColor: active ? ink : char ? BATTLE_COLORS.fill : colors.border,
                boxShadow: char ? `0px 4px 0px ${BATTLE_COLORS.fill}` : 'none',
              },
            ]}
            pointerEvents="none"
          >
            <Text style={[styles.tileChar, small && styles.tileCharSmall, { color: char ? ink : colors.secondaryText }]}>{char ?? (active ? '|' : '')}</Text>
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
        style={styles.hiddenInput}
        accessibilityLabel="Battle code"
        returnKeyType="go"
        onSubmitEditing={onSubmit}
      />
    </View>
  );
}

// Takes the code from a copied share message ("... Code: K7QPZ") or a copied code, in one tap.
export function PasteCodeButton({ onCode, compact = false }: { onCode: (code: string) => void; compact?: boolean }) {
  const { colors } = useTheme();
  const { ink } = useBattleInk();
  const reducedMotion = useReducedMotion();
  const [nothing, setNothing] = useState(false);
  useEffect(() => {
    if (!nothing) return undefined;
    const timer = setTimeout(() => setNothing(false), 2500);
    return () => clearTimeout(timer);
  }, [nothing]);
  const paste = async () => {
    const code = cleanBattleCode(await readClipboardText());
    if (isCompleteBattleCode(code)) onCode(code);
    else setNothing(true);
  };
  if (compact) {
    return (
      <Pressable
        onPress={() => void paste()}
        accessibilityRole="button"
        accessibilityLabel={nothing ? 'No code copied' : 'Paste the battle code you copied'}
        style={({ pressed }) => [
          styles.pasteIcon,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            boxShadow: `0px ${pressed ? 1 : 4}px 0px ${colors.border}`,
            transform: [{ translateY: pressed && !reducedMotion ? 3 : 0 }],
          },
        ]}
      >
        <MaterialIcons name={nothing ? 'block' : 'content-paste'} size={26} color={nothing ? colors.secondaryText : ink} />
      </Pressable>
    );
  }
  return (
    <ChunkyButton
      label={nothing ? 'No code copied' : 'Paste the code'}
      icon="content-paste"
      variant="secondary"
      onPress={() => void paste()}
      accessibilityLabel="Paste the battle code you copied"
    />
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
        : `${player.name}${player.isMe ? ' (you)' : ''}, ${player.left ? 'left the battle' : 'still playing'}`}
    >
      <PlaceBadge place={place} />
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
      ) : player.left ? (
        <View style={styles.playingPill}>
          <MaterialIcons name="logout" size={14} color={colors.secondaryText} />
          <Text style={[styles.scoreDetail, { color: colors.secondaryText }]}>left</Text>
        </View>
      ) : (
        <View style={styles.playingPill}>
          <View style={[styles.playingDot, { backgroundColor: BATTLE_COLORS.fill }]} />
          <Text style={[styles.scoreDetail, { color: colors.secondaryText }]}>playing</Text>
        </View>
      )}
    </View>
  );
}

function ChampionBanner({ champions }: { champions: BattleOverallRow[] }) {
  const { colors, isDarkMode } = useTheme();
  const reducedMotion = useReducedMotion();
  const pop = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const fanfare = useAudioPlayer(BEST_SUCCESS_SOUND, SOUND_EFFECT_OPTIONS);
  const meWon = champions.some((row) => row.isMe);
  const names = champions.map((row) => (row.isMe ? 'You' : row.name)).join(' & ');

  useEffect(() => {
    triggerSuccessHaptic();
    restartSoundEffect(fanfare);
    if (!reducedMotion) Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }).start();
    // Once, when the tournament ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View
      style={[styles.champion, { backgroundColor: isDarkMode ? '#3A2F12' : '#FFF4D6', borderColor: '#F2B544' }]}
      accessible
      accessibilityLabel={meWon ? 'You are the champion!' : `Champion: ${names}`}
    >
      <Animated.Text style={[styles.championTrophy, { transform: [{ scale: pop }] }]}>🏆</Animated.Text>
      <View style={styles.championAvatars}>
        {champions.slice(0, 4).map((row, index) => (
          <View key={`${row.name}-${index}`} style={[styles.championAvatar, { borderColor: '#F2B544' }]}>
            <AccountAvatar avatarId={row.avatarId} colorId={row.colorId} size={52} />
          </View>
        ))}
      </View>
      <Text style={[styles.championLabel, { color: isDarkMode ? '#FFD98A' : '#9A6A00' }]}>
        {champions.length > 1 ? 'CHAMPIONS' : 'CHAMPION'}
      </Text>
      <Text style={[styles.championName, { color: colors.text }]} numberOfLines={2}>
        {meWon ? (champions.length > 1 ? `${names}, a shared win!` : 'You win the tournament!') : names}
      </Text>
    </View>
  );
}

export function OverallStandings({ rows, games, final = false }: { rows: BattleOverallRow[]; games: number; final?: boolean }) {
  const { colors } = useTheme();
  const { ink, soft } = useBattleInk();
  const places = battleOverallPlaces(rows);
  const champions = rows.filter((_, index) => places[index] === 1 && rows[index].points > 0);
  return (
    <View style={[styles.overallCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {final && champions.length > 0 ? <ChampionBanner champions={champions} /> : null}
      <View style={styles.overallHeader}>
        <MaterialIcons name="emoji-events" size={22} color={ink} />
        <Text style={[styles.overallTitle, { color: colors.text }]} accessibilityRole="header">{final ? 'Final standings' : 'Overall'}</Text>
        <Text style={[styles.scoreDetail, { color: colors.secondaryText }]}>{`after ${games} games`}</Text>
      </View>
      <Text style={[styles.scoreDetail, { color: colors.secondaryText }]}>
        Each game: 1st 15 points, 2nd 12, 3rd 10, then 9 to 1.
      </Text>
      {rows.map((row, index) => (
        <View
          key={`${row.name}-${index}`}
          style={[styles.row, row.isMe && { backgroundColor: colors.primarySoft }]}
          accessible
          accessibilityLabel={`${places[index]}. ${row.name}${row.isMe ? ' (you)' : ''}, ${row.points} points, plus ${row.lastPoints} this game`}
        >
          <PlaceBadge place={places[index]} />
          <AccountAvatar avatarId={row.avatarId} colorId={row.colorId} size={38} />
          <View style={styles.rowCopy}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
              {row.name}{row.isMe ? ' (you)' : ''}
            </Text>
            <Text style={[styles.guestTag, { color: colors.secondaryText }]}>
              {[row.wins > 0 ? `${row.wins} win${row.wins > 1 ? 's' : ''}` : '', row.isGuest ? 'guest' : ''].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {row.lastPoints > 0 ? (
            <View style={[styles.gainPill, { backgroundColor: soft }]}>
              <Text style={[styles.gainText, { color: ink }]}>{`+${row.lastPoints}`}</Text>
            </View>
          ) : null}
          <View style={styles.scoreBox}>
            <Text style={[styles.score, { color: colors.text }]}>{row.points}</Text>
            <Text style={[styles.scoreDetail, { color: colors.secondaryText }]}>points</Text>
          </View>
        </View>
      ))}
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

// Above every battle game: the topic, how far along, the mistakes so far (each one costs 5 seconds) and the
// player's own countdown.
export function BattleGameHeader({
  title,
  progress,
  mistakes,
  finishBy,
  clockOffsetMs,
  code,
}: {
  title: string;
  progress?: string;
  mistakes: number;
  finishBy: number;
  clockOffsetMs: number;
  code?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.gameHeader}>
      <Text style={[styles.gameTitle, { color: colors.text }]} numberOfLines={1}>{title}</Text>
      <View style={styles.gamePills}>
        {code ? <InfoPill icon="tag">{`Code ${code}`}</InfoPill> : null}
        {progress ? <InfoPill icon="flag">{progress}</InfoPill> : null}
        <InfoPill icon="close">{mistakes === 0 ? 'No mistake' : `${mistakes} wrong · +${mistakes * 5} s`}</InfoPill>
        {finishBy ? <CountdownPill serverTime={finishBy} clockOffsetMs={clockOffsetMs} label="Finish within" urgent icon="timer" /> : null}
      </View>
    </View>
  );
}

// The waiting room: everyone who has joined, as avatars with their names.
export function LobbyPlayers({ players }: { players: BattleLobbyPlayer[] }) {
  const { colors } = useTheme();
  const { soft } = useBattleInk();
  return (
    <View style={styles.lobbyGrid}>
      {players.map((player, index) => (
        <View
          key={`${player.name}-${index}`}
          style={[styles.lobbyChip, { backgroundColor: player.isMe ? soft : colors.card, borderColor: player.isMe ? BATTLE_COLORS.fill : colors.border }]}
        >
          <AccountAvatar avatarId={player.avatarId} colorId={player.colorId} size={30} />
          <Text style={[styles.lobbyName, { color: colors.text }]} numberOfLines={1}>
            {player.name}{player.isMe ? ' (you)' : ''}
          </Text>
        </View>
      ))}
    </View>
  );
}

// 3, 2, 1 until the game starts for everyone (server time), then onDone.
export function StartCountdown({ startsAt, clockOffsetMs, onDone }: { startsAt: number; clockOffsetMs: number; onDone: () => void }) {
  const { colors } = useTheme();
  const { ink, soft } = useBattleInk();
  const reducedMotion = useReducedMotion();
  const [now, setNow] = useState(Date.now());
  const pop = useRef(new Animated.Value(1)).current;
  const msLeft = startsAt - (now + clockOffsetMs);
  const seconds = Math.max(0, Math.ceil(msLeft / 1000));
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (msLeft <= 0) doneRef.current();
  }, [msLeft]);

  useEffect(() => {
    if (seconds <= 0) return;
    triggerSelectionHaptic();
    if (reducedMotion) return;
    pop.setValue(1.4);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }).start();
  }, [pop, reducedMotion, seconds]);

  return (
    <View style={styles.countdown} accessible accessibilityLiveRegion="assertive" accessibilityLabel={seconds > 0 ? `Starting in ${seconds}` : 'Go!'}>
      <Text style={[styles.countdownLabel, { color: colors.secondaryText }]}>Get ready!</Text>
      <View style={[styles.countdownCircle, { backgroundColor: soft, borderColor: BATTLE_COLORS.fill }]}>
        <Animated.Text style={[styles.countdownNumber, { color: ink, transform: [{ scale: pop }] }]}>
          {seconds > 0 ? seconds : 'Go!'}
        </Animated.Text>
      </View>
    </View>
  );
}

const START_CHOICES: Record<BattleGameKind, { title: string; line: string }> = {
  matching: { title: 'Matching', line: 'Match words and translations' },
  writing: { title: 'Writing', line: 'Type the English words' },
  grammar: { title: 'Grammar', line: 'Answer grammar questions' },
};

export function StartBattleChoices({ onPick, onPickTheme }: { onPick: (game: BattleGameKind) => void; onPickTheme?: () => void }) {
  const reducedMotion = useReducedMotion();
  const entries = [
    ...BATTLE_GAMES.map((game) => ({
      key: game as string,
      title: START_CHOICES[game].title,
      line: START_CHOICES[game].line,
      icon: BATTLE_GAME_LOOK[game].icon as keyof typeof MaterialIcons.glyphMap,
      fill: BATTLE_GAME_LOOK[game].fill,
      edge: BATTLE_GAME_LOOK[game].edge,
      label: `Start a ${START_CHOICES[game].title} battle`,
      onPress: () => onPick(game),
    })),
    ...(onPickTheme ? [{
      key: 'theme',
      title: 'Tournament',
      line: 'Several games, overall points',
      icon: 'emoji-events' as const,
      fill: BATTLE_COLORS.button,
      edge: BATTLE_COLORS.edge,
      label: 'Start a tournament',
      onPress: onPickTheme,
    }] : []),
  ];
  return (
    <View style={styles.grid}>
      {entries.map((entry) => (
        <Pressable
          key={entry.key}
          onPress={entry.onPress}
          accessibilityRole="button"
          accessibilityLabel={entry.label}
          accessibilityHint={entry.line}
          style={({ pressed }) => [
            styles.gridTile,
            {
              backgroundColor: entry.fill,
              boxShadow: `0px ${pressed ? 2 : 6}px 0px ${entry.edge}`,
              transform: [{ translateY: pressed && !reducedMotion ? 4 : 0 }],
            },
          ]}
        >
          {entry.key === 'theme' ? (
            <View style={styles.roundsBadge}>
              <Text style={styles.roundsText}>4-5 ROUNDS</Text>
            </View>
          ) : null}
          <View style={styles.gridHead}>
            <View style={styles.gridIcon}>
              <MaterialIcons name={entry.icon} size={22} color="#FFFFFF" />
            </View>
            <Text style={styles.gridTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{entry.title}</Text>
          </View>
          <Text style={styles.gridLine}>{entry.line}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 6 },
  gridTile: { flexGrow: 1, flexBasis: '45%', borderRadius: 20, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 14, gap: 6 },
  gridHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gridIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  gridTitle: { flex: 1, color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  gridLine: { color: '#FFFFFF', fontSize: 13, fontWeight: '700', lineHeight: 17 },
  roundsBadge: { position: 'absolute', top: -8, right: 10, backgroundColor: '#FFD43B', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, transform: [{ rotate: '4deg' }], zIndex: 1 },
  roundsText: { color: '#3D2A00', fontSize: 11, fontWeight: '900', letterSpacing: 0.6 },
  gameDot: { alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 26, paddingVertical: 20, paddingHorizontal: 18, marginTop: 8, marginBottom: 16, overflow: 'hidden' },
  bannerBubble: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)' },
  bannerBubbleBig: { width: 160, height: 160, top: -40, right: -30 },
  bannerBubbleSmall: { width: 90, height: 90, bottom: -50, right: 90 },
  bannerIcon: { width: 62, height: 62, borderRadius: 18, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-6deg' }] },
  bannerCopy: { flex: 1, minWidth: 0 },
  bannerTitle: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', lineHeight: 36 },
  bannerLine: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', lineHeight: 20 },
  codeCard: { borderWidth: 2, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14, gap: 10, marginBottom: 16 },
  codeCardTitle: { fontSize: 18, fontWeight: '900', minWidth: 110 },
  codeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 8 },
  codeEntry: { flexDirection: 'row', alignItems: 'center', gap: 10, flexGrow: 1, flexBasis: 260 },
  codeTiles: { flex: 1, minWidth: 0 },
  tilesSmall: { justifyContent: 'flex-start', gap: 6 },
  tileSmall: { maxWidth: 46, borderRadius: 12 },
  tileCharSmall: { fontSize: 24 },
  bannerCompact: { paddingVertical: 12, paddingHorizontal: 14, gap: 12, marginBottom: 12, borderRadius: 22 },
  bannerIconCompact: { width: 44, height: 44, borderRadius: 13 },
  bannerTitleCompact: { fontSize: 22, lineHeight: 27 },
  bannerLineCompact: { fontSize: 14, lineHeight: 18 },
  pasteIcon: { width: 48, height: 48, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  gameHeader: { gap: 6 },
  gameTitle: { fontSize: 20, fontWeight: '900', marginTop: 6 },
  gamePills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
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
  place: { width: 26, fontSize: 15, fontWeight: '800', textAlign: 'center' },
  placeMedal: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  placeMedalText: { fontSize: 14, fontWeight: '900' },
  rowCopy: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '800' },
  guestTag: { fontSize: 12, fontWeight: '600' },
  scoreBox: { alignItems: 'flex-end' },
  score: { fontSize: 16, fontWeight: '900' },
  scoreDetail: { fontSize: 12, fontWeight: '600' },
  champion: { alignItems: 'center', gap: 6, borderWidth: 2, borderRadius: 18, paddingVertical: 16, paddingHorizontal: 12, marginBottom: 6 },
  championTrophy: { fontSize: 46, lineHeight: 56 },
  championAvatars: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  championAvatar: { borderWidth: 3, borderRadius: 999, padding: 2 },
  championLabel: { fontSize: 13, fontWeight: '900', letterSpacing: 1.5 },
  championName: { fontSize: 22, fontWeight: '900', textAlign: 'center' },
  overallCard: { borderWidth: 1, borderRadius: 22, padding: 18, marginBottom: 14, gap: 8 },
  overallHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  overallTitle: { fontSize: 20, fontWeight: '900', flex: 1 },
  gainPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  gainText: { fontSize: 13, fontWeight: '900' },
  playingPill: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  playingDot: { width: 8, height: 8, borderRadius: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  pillText: { fontSize: 14, fontWeight: '800' },
  lobbyGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lobbyChip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 999, paddingLeft: 4, paddingRight: 12, paddingVertical: 4, maxWidth: '100%' },
  lobbyName: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  countdown: { alignItems: 'center', gap: 18, marginTop: 64 },
  countdownLabel: { fontSize: 22, fontWeight: '900' },
  countdownCircle: { width: 170, height: 170, borderRadius: 85, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  countdownNumber: { fontSize: 72, fontWeight: '900' },
});
