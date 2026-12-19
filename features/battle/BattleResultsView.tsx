// The end of a battle, one view at a time: the player's own medal and place (show 'me'), or this game's board:
// a podium for the top three, then everyone else (show 'game'). Winning adds confetti and the best-result sound;
// any finish gets the big success sound once. Kept mounted while hidden so the celebration plays only once.
import React from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, View } from 'react-native';
import { useAudioPlayer } from 'expo-audio';
import Text from '../shared/ThemedText';
import useReducedMotion from '../shared/useReducedMotion';
import { triggerSuccessHaptic } from '../shared/haptics';
import { BEST_SUCCESS_SOUND, BIG_SUCCESS_SOUND, restartSoundEffect, SOUND_EFFECT_OPTIONS } from '../shared/soundEffects';
import { useTheme } from '../settings/ThemeContext';
import AccountAvatar from '../account/AccountAvatar';
import { Confetti, PlayerRow } from './BattleParts';
import {
  battleHeadline,
  battleOrdinal,
  battleStanding,
  battleStillRunning,
  formatBattleTime,
  tournamentGameLabel,
  type BattlePlayer,
  type BattleResults,
} from './battleLogic';

const BLUE = '#1C7ED6';
// ink: text on the fill. Dark on gold and silver, where white is hard to read.
const MEDAL_COLOURS: Record<number, { fill: string; edge: string; soft: string; softDark: string; ink: string }> = {
  1: { fill: '#F2B544', edge: '#C98A12', soft: '#FFF4D6', softDark: '#3A2F12', ink: '#3D2A00' },
  2: { fill: '#A9B6C8', edge: '#7D8BA0', soft: '#EEF2F7', softDark: '#262D38', ink: '#1E2733' },
  3: { fill: '#D98E5A', edge: '#A8602F', soft: '#FBEADF', softDark: '#3A2419', ink: '#FFFFFF' },
};
const OTHER_MEDAL = { fill: BLUE, edge: '#13609F', soft: '#E7F2FC', softDark: '#16263A', ink: '#FFFFFF' };
const medalFor = (place: number | null) => (place != null && MEDAL_COLOURS[place]) || OTHER_MEDAL;

const PODIUM_HEIGHTS: Record<number, number> = { 1: 110, 2: 82, 3: 62 };
const DRUMROLL_MS = 1300;
// The podium rises 3rd, then 2nd, then 1st.
const RISE_MS = 1500;
const RISE_STEPS: Record<number, number[]> = { 3: [0, 0.4], 2: [0.3, 0.7], 1: [0.6, 1] };

// One cheering line, the same rule for everyone.
const cheerFor = (place: number | null, beaten: number, playerCount: number) => {
  if (place == null || playerCount < 2) return null;
  if (place === 1) return 'Fastest in the room!';
  if (place <= 3) return 'On the podium!';
  if (beaten > 0) return beaten === 1 ? 'You beat 1 player' : `You beat ${beaten} players`;
  return 'The next one is yours!';
};

type Props = {
  results: BattleResults | null;
  code: string;
  error: string | null;
  countdown: React.ReactNode;
  show: 'me' | 'game' | 'none';
};

export default function BattleResultsView({ results, code, error, countdown, show }: Props) {
  const { colors, isDarkMode } = useTheme();
  const reducedMotion = useReducedMotion();
  const standing = React.useMemo(() => (results ? battleStanding(results) : null), [results]);
  const stillRunning = results ? battleStillRunning(results) : true;
  const place = standing?.place ?? null;
  const me = results?.players.find((player) => player.isMe);

  const pop = React.useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const rise = React.useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const confetti = React.useRef(new Animated.Value(0)).current;
  // The players below the podium come in one after another once it has risen.
  const listIn = React.useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const hasResults = !!results;
  React.useEffect(() => {
    if (!hasResults || reducedMotion) return;
    Animated.timing(listIn, { toValue: 1, duration: 900, delay: 600, useNativeDriver: true }).start();
  }, [hasResults, listIn, reducedMotion]);
  const [showConfetti, setShowConfetti] = React.useState(false);
  const bigPlayer = useAudioPlayer(BIG_SUCCESS_SOUND, SOUND_EFFECT_OPTIONS);
  const bestPlayer = useAudioPlayer(BEST_SUCCESS_SOUND, SOUND_EFFECT_OPTIONS);
  const celebrated = React.useRef(false);

  // The podium rises once there is one, also for someone who has no place of their own (the host).
  const hasPodium = (standing?.podium.length ?? 0) > 0;
  const risen = React.useRef(false);
  React.useEffect(() => {
    if (!hasPodium || place != null || risen.current || reducedMotion) return;
    risen.current = true;
    Animated.timing(rise, { toValue: 1, duration: RISE_MS, useNativeDriver: true }).start();
  }, [hasPodium, place, reducedMotion, rise]);

  // Once, when this player's place first shows: a short drumroll on a "?" medal, then the medal pops with the
  // place, the podium rises, a winner gets confetti.
  const [revealed, setRevealed] = React.useState(false);
  const drum = React.useRef(new Animated.Value(0)).current;
  const latest = React.useRef({ bestPlayer, bigPlayer, finishedCount: standing?.finishedCount ?? 0 });
  latest.current = { bestPlayer, bigPlayer, finishedCount: standing?.finishedCount ?? 0 };
  React.useEffect(() => {
    if (place == null || celebrated.current) return undefined;
    celebrated.current = true;
    risen.current = true;
    const reveal = () => {
      setRevealed(true);
      triggerSuccessHaptic();
      const { bestPlayer: best, bigPlayer: big, finishedCount } = latest.current;
      restartSoundEffect(place === 1 && finishedCount > 1 ? best : big);
      if (reducedMotion) return;
      pop.setValue(0);
      Animated.sequence([
        Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
        Animated.timing(rise, { toValue: 1, duration: RISE_MS, useNativeDriver: true }),
      ]).start();
      if (place === 1) {
        setShowConfetti(true);
        Animated.timing(confetti, { toValue: 1, duration: 1400, delay: 250, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(
          () => setShowConfetti(false)
        );
      }
    };
    if (reducedMotion) {
      reveal();
      return undefined;
    }
    pop.setValue(1);
    const roll = Animated.loop(
      Animated.sequence([
        Animated.timing(drum, { toValue: 1, duration: 90, useNativeDriver: true }),
        Animated.timing(drum, { toValue: -1, duration: 180, useNativeDriver: true }),
        Animated.timing(drum, { toValue: 0, duration: 90, useNativeDriver: true }),
      ])
    );
    roll.start();
    let done = false;
    const timer = setTimeout(() => {
      done = true;
      roll.stop();
      drum.setValue(0);
      reveal();
    }, DRUMROLL_MS);
    return () => {
      clearTimeout(timer);
      roll.stop();
      // Interrupted before the reveal: the next run starts the drumroll again.
      if (!done) celebrated.current = false;
    };
  }, [confetti, drum, place, pop, reducedMotion, rise]);
  const shownPlace = revealed || reducedMotion ? place : null;
  const medal = medalFor(shownPlace);

  // Coming to the board: the podium rises and the list comes in again, as the reveal.
  const shownBefore = React.useRef(show);
  React.useEffect(() => {
    if (show !== 'game' || shownBefore.current === 'game' || reducedMotion) {
      shownBefore.current = show;
      return;
    }
    shownBefore.current = show;
    rise.setValue(0);
    listIn.setValue(0);
    Animated.parallel([
      Animated.timing(rise, { toValue: 1, duration: RISE_MS, useNativeDriver: true }),
      Animated.timing(listIn, { toValue: 1, duration: 900, delay: 450, useNativeDriver: true }),
    ]).start();
  }, [listIn, reducedMotion, rise, show]);

  if (show === 'none') return null;

  if (!results || !standing) {
    return (
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <ActivityIndicator color={BLUE} accessibilityLabel="Loading the results" />
      </View>
    );
  }

  const headline = battleHeadline(standing, stillRunning);
  const cheer = stillRunning ? (standing.beaten > 0 ? `You beat ${standing.beaten} so far` : null) : cheerFor(place, standing.beaten, standing.playerCount);
  const waitingFor = results.players.filter((player) => !player.finished && !player.left).length;
  // The host who runs the board without playing: a live board, not a medal for a place they cannot have.
  const hosting = results.isCreator && !me;
  // A lone finisher still gets the podium, unless it is the player looking at their own result.
  const showPodium = standing.podium.length >= 2 || (standing.podium.length === 1 && !standing.podium[0].isMe);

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
        <View style={[styles.podiumAvatar, { borderColor: player.isMe ? colors.text : colours.fill }]}>
          <AccountAvatar avatarId={player.avatarId} colorId={player.colorId} size={columnPlace === 1 ? 50 : 44} />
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
              transform: [{ translateY: rise.interpolate({ inputRange: RISE_STEPS[columnPlace], outputRange: [PODIUM_HEIGHTS[columnPlace], 0], extrapolate: 'clamp', easing: Easing.out(Easing.back(1.4)) }) }],
              opacity: rise.interpolate({ inputRange: RISE_STEPS[columnPlace], outputRange: [0, 1], extrapolate: 'clamp' }),
            },
          ]}
        >
          <Text style={styles.podiumPlace}>{columnPlace}</Text>
        </Animated.View>
      </View>
    );
  };

  const renderHostHero = () => (
    <View style={[styles.hero, { backgroundColor: isDarkMode ? OTHER_MEDAL.softDark : OTHER_MEDAL.soft, borderColor: OTHER_MEDAL.fill }]}>
      <Text style={[styles.heroLabel, { color: colors.secondaryText }]}>
        {tournamentGameLabel(results) ?? `${results.lessonTitle} · ${code}`}
      </Text>
      <Text style={[styles.headline, { color: colors.text }]} accessibilityRole="header">
        {stillRunning ? 'Live results' : 'Final results'}
      </Text>
      <Text style={[styles.myScore, { color: colors.text }]} accessibilityLiveRegion="polite">
        {standing.playerCount === 0
          ? 'Nobody has joined yet'
          : `${standing.finishedCount} of ${standing.playerCount} finished`}
      </Text>
      {stillRunning ? countdown : null}
      {error ? <Text style={[styles.waiting, { color: colors.dangerText }]}>{error}</Text> : null}
    </View>
  );

  if (show === 'game') {
    const nobodyElse = !showPodium && standing.others.length === 0;
    return (
      <View>
        {hosting ? renderHostHero() : null}
        {showPodium ? (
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
              // Finished players come first, after the three on the podium.
              const rowPlace = player.finished ? 4 + index : null;
              const start = Math.min(index, 8) * 0.08;
              return (
                <Animated.View
                  key={`${player.name}-${index}`}
                  style={{
                    opacity: listIn.interpolate({ inputRange: [start, start + 0.35], outputRange: [0, 1], extrapolate: 'clamp' }),
                    transform: [{ translateY: listIn.interpolate({ inputRange: [start, start + 0.35], outputRange: [12, 0], extrapolate: 'clamp' }) }],
                  }}
                >
                  <PlayerRow player={player} place={rowPlace} />
                </Animated.View>
              );
            })}
          </View>
        ) : null}
        {nobodyElse && !hosting ? (
          <View style={[styles.card, styles.centred, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <ActivityIndicator color={BLUE} />
            <Text style={[styles.waiting, { color: colors.secondaryText }]}>
              {waitingFor > 0 ? 'Nobody else has finished yet.' : 'You were the only player.'}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View>
      {hosting ? renderHostHero() : (
        <View style={[styles.hero, { backgroundColor: isDarkMode ? medal.softDark : medal.soft, borderColor: medal.fill }]}>
          <Text style={[styles.heroLabel, { color: colors.secondaryText }]}>
            {tournamentGameLabel(results) ?? `${results.lessonTitle} · ${code}`}
          </Text>
          <View style={styles.medalWrap}>
            <Animated.View
              style={[
                styles.medal,
                { backgroundColor: medal.fill, boxShadow: `0px 5px 0px ${medal.edge}` },
                {
                  transform: [
                    { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
                    { rotate: drum.interpolate({ inputRange: [-1, 1], outputRange: ['-10deg', '10deg'] }) },
                  ],
                  opacity: pop,
                },
              ]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text style={styles.medalNumber}>{shownPlace ?? '?'}</Text>
            </Animated.View>
            {showConfetti ? <Confetti value={confetti} /> : null}
          </View>
          <Text style={[styles.headline, { color: colors.text }]} accessibilityRole="header">
            {place != null && shownPlace == null ? 'And your place is...' : headline}
          </Text>
          {me?.finished ? (
            <View style={styles.scoreLine}>
              <Text style={[styles.myScore, { color: colors.text }]}>{formatBattleTime(me.scoreMs ?? 0)}</Text>
              <Text style={[styles.myScoreDetail, { color: colors.secondaryText }]}>
                {formatBattleTime(me.timeMs ?? 0)} + {me.mistakes ?? 0} wrong
              </Text>
            </View>
          ) : null}
          {cheer && shownPlace != null ? (
            <View style={[styles.beatPill, { backgroundColor: medal.fill }]}>
              <Text style={[styles.beatText, { color: medal.ink }]}>{cheer}</Text>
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
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centred: { alignItems: 'center', gap: 10 },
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
  headline: { fontSize: 32, fontWeight: '900', textAlign: 'center' },
  scoreLine: { alignItems: 'center' },
  myScore: { fontSize: 26, fontWeight: '900' },
  myScoreDetail: { fontSize: 14, fontWeight: '600' },
  beatPill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6, marginTop: 2 },
  beatText: { fontSize: 15, fontWeight: '900' },
  waiting: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 14, overflow: 'hidden' },
  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10 },
  podiumColumn: { flex: 1, alignItems: 'center', gap: 2 },
  // A ring around the avatar in the medal's colour (the player's text colour for "you").
  podiumAvatar: { borderWidth: 3, borderRadius: 22, padding: 2, marginBottom: 2 },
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
});
