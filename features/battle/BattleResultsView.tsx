// The end of a battle: a medal with the player's place, a podium for the top three, then everyone else.
// Winning adds confetti and the best-result sound; any finish gets the big success sound once.
import React from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, View } from 'react-native';
import { useAudioPlayer } from 'expo-audio';
import Text from '../shared/ThemedText';
import useReducedMotion from '../shared/useReducedMotion';
import { triggerSuccessHaptic } from '../shared/haptics';
import { BEST_SUCCESS_SOUND, BIG_SUCCESS_SOUND, restartSoundEffect, SOUND_EFFECT_OPTIONS } from '../shared/soundEffects';
import { useTheme } from '../settings/ThemeContext';
import {
  battleHeadline,
  battleOrdinal,
  battleStanding,
  battleStillRunning,
  formatBattleTime,
  type BattlePlayer,
  type BattleResults,
} from './battleLogic';

const BLUE = '#1C7ED6';
const MEDAL_COLOURS: Record<number, { fill: string; edge: string; soft: string; softDark: string }> = {
  1: { fill: '#F2B544', edge: '#C98A12', soft: '#FFF4D6', softDark: '#3A2F12' },
  2: { fill: '#A9B6C8', edge: '#7D8BA0', soft: '#EEF2F7', softDark: '#262D38' },
  3: { fill: '#D98E5A', edge: '#A8602F', soft: '#FBEADF', softDark: '#3A2419' },
};
const OTHER_MEDAL = { fill: BLUE, edge: '#13609F', soft: '#E7F2FC', softDark: '#16263A' };
const medalFor = (place: number | null) => (place != null && MEDAL_COLOURS[place]) || OTHER_MEDAL;

const PODIUM_HEIGHTS: Record<number, number> = { 1: 110, 2: 82, 3: 62 };
const CONFETTI_COLOURS = ['#F2B544', '#1A7FD4', '#8B6CF0', '#34C8B4', '#EF7A6B', '#FFE27A'];
const CONFETTI = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2 + ((i * 37) % 10) / 20;
  const distance = 110 + ((i * 53) % 70);
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance * 0.8 - 30,
    spin: ((i * 71) % 360) - 180,
    colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
    wide: i % 3 === 0,
  };
});

function Confetti({ value }: { value: Animated.Value }) {
  return (
    <View pointerEvents="none" style={styles.confettiOrigin} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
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
                { translateY: value.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, piece.y, piece.y + 50] }) },
                { rotate: value.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${piece.spin}deg`] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const initialOf = (name: string) => (Array.from(name.trim())[0] ?? '?').toUpperCase();

type Props = {
  results: BattleResults | null;
  code: string;
  error: string | null;
  countdown: React.ReactNode;
};

export default function BattleResultsView({ results, code, error, countdown }: Props) {
  const { colors, isDarkMode } = useTheme();
  const reducedMotion = useReducedMotion();
  const standing = React.useMemo(() => (results ? battleStanding(results) : null), [results]);
  const stillRunning = results ? battleStillRunning(results) : true;
  const place = standing?.place ?? null;
  const me = results?.players.find((player) => player.isMe);
  const medal = medalFor(place);

  const pop = React.useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const rise = React.useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const confetti = React.useRef(new Animated.Value(0)).current;
  const [showConfetti, setShowConfetti] = React.useState(false);
  const bigPlayer = useAudioPlayer(BIG_SUCCESS_SOUND, SOUND_EFFECT_OPTIONS);
  const bestPlayer = useAudioPlayer(BEST_SUCCESS_SOUND, SOUND_EFFECT_OPTIONS);
  const celebrated = React.useRef(false);

  // Once, when this player's place first shows: the medal pops, the podium rises, a winner gets confetti.
  React.useEffect(() => {
    if (place == null || celebrated.current) return;
    celebrated.current = true;
    triggerSuccessHaptic();
    restartSoundEffect(place === 1 && (standing?.finishedCount ?? 0) > 1 ? bestPlayer : bigPlayer);
    if (reducedMotion) return;
    Animated.sequence([
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
      Animated.timing(rise, { toValue: 1, duration: 520, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }),
    ]).start();
    if (place === 1) {
      setShowConfetti(true);
      Animated.timing(confetti, { toValue: 1, duration: 1400, delay: 250, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(
        () => setShowConfetti(false)
      );
    }
  }, [bestPlayer, bigPlayer, confetti, place, pop, reducedMotion, rise, standing?.finishedCount]);

  if (!results || !standing) {
    return (
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <ActivityIndicator color={BLUE} accessibilityLabel="Loading the results" />
      </View>
    );
  }

  const headline = battleHeadline(standing, stillRunning);
  const waitingFor = standing.playerCount - standing.finishedCount;

  const renderPodiumColumn = (player: BattlePlayer | undefined, columnPlace: number) => {
    if (!player) return <View key={columnPlace} style={styles.podiumColumn} />;
    const colours = medalFor(columnPlace);
    return (
      <View
        key={columnPlace}
        style={styles.podiumColumn}
        accessible
        accessibilityLabel={`${battleOrdinal(columnPlace)}: ${player.name}${player.isMe ? ' (you)' : ''}, ${formatBattleTime(player.scoreMs ?? 0)}`}
      >
        <View style={[styles.podiumAvatar, { backgroundColor: colours.fill, borderColor: player.isMe ? colors.text : '#FFFFFF' }]}>
          <Text style={styles.podiumInitial}>{initialOf(player.name)}</Text>
        </View>
        <Text style={[styles.podiumName, { color: colors.text }]} numberOfLines={1}>
          {player.isMe ? 'You' : player.name}
        </Text>
        <Text style={[styles.podiumTime, { color: colors.secondaryText }]}>{formatBattleTime(player.scoreMs ?? 0)}</Text>
        <Animated.View
          style={[
            styles.podiumBlock,
            {
              height: PODIUM_HEIGHTS[columnPlace],
              backgroundColor: colours.fill,
              boxShadow: `0px 4px 0px ${colours.edge}`,
              transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [PODIUM_HEIGHTS[columnPlace], 0] }) }],
              opacity: rise,
            },
          ]}
        >
          <Text style={styles.podiumPlace}>{columnPlace}</Text>
        </Animated.View>
      </View>
    );
  };

  return (
    <View>
      <View style={[styles.hero, { backgroundColor: isDarkMode ? medal.softDark : medal.soft, borderColor: medal.fill }]}>
        <Text style={[styles.heroLabel, { color: colors.secondaryText }]}>
          {results.lessonTitle} · {code}
        </Text>
        <View style={styles.medalWrap}>
          <Animated.View
            style={[
              styles.medal,
              { backgroundColor: medal.fill, boxShadow: `0px 5px 0px ${medal.edge}` },
              { transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }], opacity: pop },
            ]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text style={styles.medalNumber}>{place ?? '?'}</Text>
          </Animated.View>
          {showConfetti ? <Confetti value={confetti} /> : null}
        </View>
        <Text style={[styles.headline, { color: colors.text }]} accessibilityRole="header">{headline}</Text>
        {me?.finished ? (
          <View style={styles.scoreLine}>
            <Text style={[styles.myScore, { color: colors.text }]}>{formatBattleTime(me.scoreMs ?? 0)}</Text>
            <Text style={[styles.myScoreDetail, { color: colors.secondaryText }]}>
              {formatBattleTime(me.timeMs ?? 0)} + {me.mistakes ?? 0} wrong
            </Text>
          </View>
        ) : null}
        {standing.beaten > 0 ? (
          <View style={[styles.beatPill, { backgroundColor: medal.fill }]}>
            <Text style={styles.beatText}>
              {standing.beaten === 1 ? 'You beat 1 player' : `You beat ${standing.beaten} players`}
            </Text>
          </View>
        ) : null}
        {stillRunning && waitingFor > 0 ? (
          <Text style={[styles.waiting, { color: colors.secondaryText }]}>
            {waitingFor === 1 ? 'Waiting for 1 player...' : `Waiting for ${waitingFor} players...`}
          </Text>
        ) : null}
        {countdown}
        {error ? <Text style={[styles.waiting, { color: colors.dangerText }]}>{error}</Text> : null}
      </View>

      {standing.podium.length >= 2 ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.podium}>
            {renderPodiumColumn(standing.podium[1], 2)}
            {renderPodiumColumn(standing.podium[0], 1)}
            {renderPodiumColumn(standing.podium[2], 3)}
          </View>
        </View>
      ) : null}

      {standing.others.length > 0 ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {standing.others.map((player, index) => {
            const rowPlace = player.finished ? 4 + index : null;
            return (
              <View
                key={`${player.name}-${index}`}
                style={[styles.row, { borderColor: colors.border }, player.isMe && { backgroundColor: colors.primarySoft }]}
                accessible
                accessibilityLabel={rowPlace
                  ? `${rowPlace}. ${player.name}, ${formatBattleTime(player.scoreMs ?? 0)}`
                  : `${player.name}, still playing`}
              >
                <Text style={[styles.rowPlace, { color: colors.text }]}>{rowPlace ? `${rowPlace}.` : '...'}</Text>
                <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>
                  {player.name}{player.isMe ? ' (you)' : ''}
                </Text>
                <Text style={[styles.rowScore, { color: player.finished ? colors.text : colors.secondaryText }]}>
                  {player.finished ? formatBattleTime(player.scoreMs ?? 0) : 'playing'}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderWidth: 2, borderRadius: 24, padding: 20, marginBottom: 14, alignItems: 'center', gap: 8 },
  heroLabel: { fontSize: 14, fontWeight: '700' },
  medalWrap: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginVertical: 4 },
  medal: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalNumber: { color: '#FFFFFF', fontSize: 54, fontWeight: '900', lineHeight: 62 },
  confettiOrigin: { position: 'absolute', top: 60, left: 60, width: 0, height: 0 },
  confettiPiece: { position: 'absolute', borderRadius: 2 },
  headline: { fontSize: 32, fontWeight: '900', textAlign: 'center' },
  scoreLine: { alignItems: 'center' },
  myScore: { fontSize: 26, fontWeight: '900' },
  myScoreDetail: { fontSize: 14, fontWeight: '600' },
  beatPill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6, marginTop: 2 },
  beatText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  waiting: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 14, overflow: 'hidden' },
  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10 },
  podiumColumn: { flex: 1, alignItems: 'center', gap: 2 },
  podiumAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  podiumInitial: { color: '#FFFFFF', fontSize: 20, fontWeight: '900' },
  podiumName: { fontSize: 15, fontWeight: '800', maxWidth: '100%' },
  podiumTime: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  podiumBlock: {
    width: '100%',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    alignItems: 'center',
    paddingTop: 8,
  },
  podiumPlace: { color: '#FFFFFF', fontSize: 30, fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 8, borderTopWidth: 1, borderRadius: 10 },
  rowPlace: { width: 30, fontSize: 16, fontWeight: '800' },
  rowName: { flex: 1, fontSize: 16, fontWeight: '700' },
  rowScore: { fontSize: 16, fontWeight: '800' },
});
