import React from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../types/navigationTypes';
import Text from '../shared/ThemedText';
import BackButton from '../shared/BackButton';
import { DesktopTypographyProvider } from '../shared/DesktopTypography';
import { getTopSafeAreaInset } from '../shared/responsiveLayout';
import useReducedMotion from '../shared/useReducedMotion';
import { useTheme } from '../settings/ThemeContext';
import { looksLikeEmail } from '../shared/looksLikeEmail';
import { useAccount } from '../account/AccountContext';
import { fetchLeaderboard, flushQueuedCloudUploads, isLeaderboardUnavailable, setLeaderboardHidden } from '../account/accountStorage';
import { getWeekXp, syncDailyXpToCloud } from '../progress/dailyXpStorage';
import {
  BoardPlaceholder,
  boardSettledAfter,
  NearYouList,
  NudgeCard,
  PodiumColumn,
  TopList,
  useBoardColors,
} from './LeaderboardParts';
import {
  buildBoardView,
  buildNewXpChip,
  buildNudge,
  detectPlaceChange,
  findPassedRow,
  LEADERBOARD_TITLE,
  parseLeaderboard,
  placeChangeAnnouncement,
  schoolYearStart,
  TOP_LIST_SIZE,
  type BoardView,
  type LeaderboardData,
  type LeaderboardRow,
  type LeaderboardScope,
  type NewXpChip,
  type Nudge,
} from './leaderboardLogic';
import { loadSeenBoard, saveSeenBoard } from './leaderboardStorage';
import LeaderboardNamePrompt from './LeaderboardNamePrompt';
import { isNetworkError } from '../shared/networkErrors';
import { hasWeekResults, lastWeekRowLabel, shouldShowWeekResults, type WeekResults } from './weekResultsLogic';
import { loadSeenResultsWeek, loadWeekResults, saveSeenResultsWeek } from './weekResultsStorage';
import { PRESSED_SINK, PRESSED_DIM } from '../shared/uiPrimitives';

// "Podium + the kids near you": the top three, the places around the student, and a nudge
// toward the next one up. Ranking happens in Supabase (get_leaderboard); this screen draws it.

const COLUMN_MAX_WIDTH = 560;

const scopeSubtitle = (scope: LeaderboardScope) =>
  scope === 'week' ? 'XP this week' : scope === 'year' ? 'XP this school year' : 'XP all time';

const loadErrorMessage = (error: unknown) => (isNetworkError(error)
  ? 'Check your internet connection, then try again.'
  : 'Something went wrong on our side. Try again in a minute.');
const BLUE = '#1A7FD4';
const BLUE_EDGE = '#13609F';

type ReadyState = {
  status: 'ready';
  data: LeaderboardData;
  view: BoardView;
  nudge: Nudge | null;
  chip: NewXpChip | null;
  passed: LeaderboardRow | null;
  // Changes whenever the board has to replay its opening animation.
  boardKey: string;
};

type ScreenState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'unavailable' }
  | { status: 'error'; message: string }
  | ReadyState;

const SCOPES: Array<{ id: LeaderboardScope; label: string }> = [
  { id: 'week', label: 'This week' },
  { id: 'year', label: 'School year' },
  { id: 'all', label: 'All time' },
];

// Second, first, third: the winner stands in the middle.
const PODIUM_ORDER = [2, 1, 3] as const;
// The bars grow third, second, first.
const GROW_ORDER: Record<number, number> = { 3: 0, 2: 1, 1: 2 };

export default function LeaderboardScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Leaderboard'>>();
  const { colors, isAndroidStatusBarEnabled } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { isConfigured, session, accountAvatarId, accountAvatarColorId, updateAccountDisplayName } = useAccount();
  const reducedMotion = useReducedMotion();
  const board = useBoardColors();

  const [scope, setScope] = React.useState<LeaderboardScope>('week');
  const [state, setState] = React.useState<ScreenState>({ status: 'loading' });
  const [announcement, setAnnouncement] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [showTop, setShowTop] = React.useState(false);
  const loadCounter = React.useRef(0);
  const accountId = session?.user.id ?? null;
  const [lastWeek, setLastWeek] = React.useState<WeekResults | null>(null);
  const titleRef = React.useRef<View>(null);
  // Set when Week results opens from here, so focus comes back to the title when it closes.
  const focusTitleOnReturn = React.useRef(route.params?.focusTitle === true);

  React.useEffect(() => {
    if (!accountId) return undefined;
    let active = true;
    Promise.all([loadWeekResults(accountId), loadSeenResultsWeek(accountId)])
      .then(async ([results, seenWeek]) => {
        if (!active) return;
        setLastWeek(results);
        // The first visit after the weekly reset opens the results, once per week.
        if (!results || !shouldShowWeekResults(results, seenWeek) || !navigation.isFocused()) return;
        await saveSeenResultsWeek(accountId, results.weekStart);
        if (!active) return;
        focusTitleOnReturn.current = true;
        navigation.navigate('WeekResults', { results, from: 'leaderboard' });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [accountId, navigation]);

  useFocusEffect(
    React.useCallback(() => {
      if (!focusTitleOnReturn.current) return undefined;
      focusTitleOnReturn.current = false;
      const timer = setTimeout(() => {
        const node = titleRef.current ? findNodeHandle(titleRef.current) : null;
        if (node) {
          try {
            AccessibilityInfo.setAccessibilityFocus(node);
          } catch {}
        }
      }, 350);
      return () => clearTimeout(timer);
    }, [])
  );

  const openLastWeek = () => {
    if (!lastWeek) return;
    focusTitleOnReturn.current = true;
    navigation.navigate('WeekResults', { results: lastWeek, replay: true, from: 'leaderboard' });
  };

  const announce = React.useCallback((message: string) => {
    if (!message) return;
    setAnnouncement(message);
    try {
      AccessibilityInfo.announceForAccessibility(message);
    } catch {}
  }, []);

  const load = React.useCallback(async (nextScope: LeaderboardScope) => {
    const loadId = ++loadCounter.current;

    if (!isConfigured || !accountId) {
      setState({ status: 'signedOut' });
      return;
    }

    setState({ status: 'loading' });

    try {
      // The boards are built from what reached Supabase, so send what is still waiting first: the XP
      // total, and for the weekly board the days.
      await flushQueuedCloudUploads();
      if (nextScope === 'week') await syncDailyXpToCloud();

      const data = parseLeaderboard(await fetchLeaderboard(nextScope));
      if (!data) throw new Error('Unreadable leaderboard');

      const view = buildBoardView(data);
      let chip: NewXpChip | null = null;
      let passed: LeaderboardRow | null = null;
      const messages: string[] = [];

      if (nextScope === 'week') {
        const [seen, week] = await Promise.all([loadSeenBoard(accountId), getWeekXp()]);
        chip = buildNewXpChip(seen, week);
        const change = detectPlaceChange(seen, week.weekStart, data.mePlace);
        passed = findPassedRow(view, change);
        if (chip) messages.push(`You earned ${chip.amount} XP from ${chip.label}`);
        if (change) messages.push(placeChangeAnnouncement(change));
        // Saved straight away, so the chip and the passing animation play once, on the first
        // visit after they happened.
        await saveSeenBoard(accountId, { weekStart: week.weekStart, xp: week.xp, sources: week.sources, place: data.mePlace });
      }

      if (loadId !== loadCounter.current) return;

      setState({
        status: 'ready',
        data,
        view,
        nudge: buildNudge(data),
        chip,
        passed,
        boardKey: `${loadId}`,
      });
      announce(messages.join('. '));
    } catch (error) {
      if (loadId !== loadCounter.current) return;
      if (isLeaderboardUnavailable(error)) {
        setState({ status: 'unavailable' });
        return;
      }
      setState({ status: 'error', message: loadErrorMessage(error) });
    }
  }, [accountId, announce, isConfigured]);

  React.useEffect(() => {
    void load(scope);
  }, [load, scope]);

  const changeHidden = React.useCallback(async (hidden: boolean) => {
    setBusy(true);
    try {
      await setLeaderboardHidden(hidden);
      await load(scope);
    } catch (error) {
      setState(isLeaderboardUnavailable(error)
        ? { status: 'unavailable' }
        : { status: 'error', message: loadErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }, [load, scope]);

  const animate = !reducedMotion;
  const topInset = getTopSafeAreaInset(Platform.OS, insets.top, isAndroidStatusBarEnabled);
  const gutter = windowWidth >= 480 ? 24 : 16;

  const cardStyle = { backgroundColor: board.card, boxShadow: `0px 3px 0px ${board.shadow}` } as const;

  const renderMessageCard = (title: string, body: string, action?: { label: string; onPress: () => void }) => (
    <View style={[styles.card, cardStyle]}>
      <Text style={[styles.messageTitle, { color: board.text }]}>{title}</Text>
      <Text style={[styles.messageBody, { color: board.muted }]}>{body}</Text>
      {action ? (
        <Pressable
          onPress={action.onPress}
          style={({ pressed }) => [
            styles.primaryButton,
            { boxShadow: pressed ? `0px 1px 0px ${BLUE_EDGE}` : `0px 4px 0px ${BLUE_EDGE}`, transform: [{ translateY: pressed ? 3 : 0 }] },
          ]}
          accessibilityRole="button"
          accessibilityLabel={action.label}
        >
          <Text style={styles.primaryButtonText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const renderBoard = (ready: ReadyState) => {
    const { data, view, nudge, chip, passed, boardKey } = ready;
    // The student's own picture is on their device, so it shows even before the server has it.
    const withMyPicture = (row: LeaderboardRow) =>
      row.me ? { ...row, avatarId: accountAvatarId ?? row.avatarId, colorId: accountAvatarColorId ?? row.colorId } : row;
    const nearYouRows = view.nearYou.map(withMyPicture);
    const topRows = view.topList.map(withMyPicture);
    const meBelowTop = view.meBelowTop ? withMyPicture(view.meBelowTop) : null;
    const topLabel = `top ${TOP_LIST_SIZE}`;
    const byPlace = new Map(view.podium.map((row) => [row.place, withMyPicture(row)]));
    const chipDelay = boardSettledAfter(view.nearYou.length) - 120;

    return (
      <View key={`${scope}-${boardKey}`}>
        {scope === 'week' && hasWeekResults(lastWeek) ? (
          <Pressable
            onPress={openLastWeek}
            style={({ pressed }) => [styles.lastWeekRow, cardStyle, { opacity: pressed ? 0.8 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel={`${lastWeekRowLabel(lastWeek.place)}. See results`}
          >
            <Text style={[styles.topButtonText, { color: board.text, flexShrink: 1 }]} numberOfLines={1}>
              {lastWeekRowLabel(lastWeek.place)}
            </Text>
            <Text style={[styles.topButtonText, { color: BLUE }]}>See results</Text>
          </Pressable>
        ) : null}
        <View style={[styles.card, cardStyle]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: board.text }]} numberOfLines={1}>{LEADERBOARD_TITLE}</Text>
            <Text style={[styles.cardSub, { color: board.muted }]}>
              {scopeSubtitle(scope)}
            </Text>
          </View>

          {view.podium.length === 0 ? (
            <Text style={[styles.messageBody, { color: board.muted }]}>Nobody is on the board yet. Be the first!</Text>
          ) : (
            <View style={styles.podium}>
              {PODIUM_ORDER.map((place) => {
                const row = byPlace.get(place);
                if (!row) return <View key={place} style={styles.podiumGap} />;
                return (
                  <PodiumColumn
                    key={place}
                    row={row}
                    growOrder={GROW_ORDER[place]}
                    animate={animate}
                    chip={chip}
                    chipDelay={chipDelay}
                  />
                );
              })}
            </View>
          )}

          {view.nearYou.length > 0 ? (
            <>
              <Text style={[styles.spotLabel, { color: board.muted }]} accessibilityRole="header">YOUR SPOT</Text>
              <NearYouList rows={nearYouRows} passedRow={passed} chip={chip} animate={animate} />
            </>
          ) : null}

          {nudge ? <NudgeCard nudge={nudge} animate={animate} delay={boardSettledAfter(view.nearYou.length)} /> : null}
        </View>

        {view.topList.length > view.podium.length ? (
          <>
            <Pressable
              onPress={() => setShowTop((open) => !open)}
              style={({ pressed }) => [styles.topButton, cardStyle, { opacity: pressed ? 0.8 : 1 }]}
              accessibilityRole="button"
              accessibilityState={{ expanded: showTop }}
              accessibilityLabel={showTop ? `Hide the ${topLabel}` : `See the ${topLabel}`}
            >
              <Text style={[styles.topButtonText, { color: board.text }]}>
                {showTop ? `Hide the ${topLabel}` : `See the ${topLabel}`}
              </Text>
              <Text style={[styles.topButtonText, { color: board.muted }]}>{showTop ? '▲' : '▼'}</Text>
            </Pressable>
            {showTop ? (
              <View style={[styles.card, cardStyle]}>
                <Text style={[styles.cardTitle, { color: board.text, marginBottom: 14 }]} accessibilityRole="header">
                  {topLabel[0].toUpperCase() + topLabel.slice(1)}
                </Text>
                <TopList rows={topRows} meBelow={meBelowTop} />
              </View>
            ) : null}
          </>
        ) : null}

        {data.hidden ? (
          <View style={styles.footerBlock}>
            <Text style={[styles.footerNote, { color: board.muted }]}>
              You are hidden from the leaderboard, so nobody can see your name here.
            </Text>
            <Pressable
              onPress={() => void changeHidden(false)}
              disabled={busy}
              style={({ pressed }) => [styles.linkButton, pressed && PRESSED_DIM]}
              accessibilityRole="button"
              accessibilityLabel="Show me on the leaderboard again"
            >
              <Text style={[styles.linkButtonText, { color: BLUE }]}>Show me again</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.footerBlock}>
            <Text style={[styles.footerNote, { color: board.muted }]}>
              {scope === 'week'
                ? 'The week starts again every Monday.'
                : scope === 'year'
                  ? `Counted from 1 September ${schoolYearStart().getFullYear()}. A new school year starts every 1 September.`
                  : 'Every XP you have earned in Ellie, since your first lesson.'}
            </Text>
            {data.mePlace ? (
              <Pressable
                onPress={() => void changeHidden(true)}
                disabled={busy}
                style={({ pressed }) => [styles.linkButton, pressed && PRESSED_DIM]}
                accessibilityRole="button"
                accessibilityLabel="Hide me from the leaderboard"
              >
                <Text style={[styles.linkButtonText, { color: board.muted }]}>Hide me from the leaderboard</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </View>
    );
  };

  const renderContent = () => {
    switch (state.status) {
      case 'loading':
        return (
          <View style={[styles.card, cardStyle]}>
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: board.text }]} numberOfLines={1}>{LEADERBOARD_TITLE}</Text>
              <Text style={[styles.cardSub, { color: board.muted }]}>{scopeSubtitle(scope)}</Text>
            </View>
            <BoardPlaceholder />
          </View>
        );
      case 'signedOut':
        return renderMessageCard(
          'Join the leaderboard',
          'Sign in to your Ellie account to see how you compare with other students.',
          isConfigured ? { label: 'Sign in', onPress: () => navigation.navigate('Account') } : undefined
        );
      case 'unavailable':
        return renderMessageCard('Not open yet', 'The leaderboard is not open yet. Come back soon!');
      case 'error':
        return renderMessageCard('Could not load the leaderboard', state.message, {
          label: 'Try again',
          onPress: () => void load(scope),
        });
      default:
        return renderBoard(state);
    }
  };

  return (
    <DesktopTypographyProvider mode="fit">
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={{ paddingTop: topInset, paddingBottom: insets.bottom + 40 }}
      >
        <View style={styles.wrap}>
          <BackButton onPress={() => navigation.goBack()} />

          <View style={[styles.column, { paddingHorizontal: gutter }]}>
            <View ref={titleRef} accessible accessibilityRole="header" accessibilityLabel="Leaderboard">
              <Text style={[styles.title, { color: colors.text }]}>Leaderboard</Text>
            </View>

            <View style={styles.tabs} accessibilityRole="tablist">
              {SCOPES.map((item) => {
                const selected = scope === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setScope(item.id)}
                    style={({ pressed }) => [
                      styles.tab,
                      selected
                        ? { backgroundColor: BLUE, boxShadow: `0px 3px 0px ${BLUE_EDGE}` }
                        : { backgroundColor: board.card, boxShadow: `0px 3px 0px ${board.shadow}` },
                      pressed && PRESSED_SINK,
                    ]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    accessibilityLabel={item.label}
                  >
                    <Text style={[styles.tabText, { color: selected ? '#FFFFFF' : board.text }]}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {session && looksLikeEmail(session.user.displayName) ? (
              <LeaderboardNamePrompt
                currentName={session.user.displayName}
                onSave={(name) => updateAccountDisplayName(name)}
              />
            ) : null}

            {renderContent()}
          </View>
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.liveRegion}>{announcement}</Text>
      </ScrollView>
    </DesktopTypographyProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  wrap: { width: '100%', maxWidth: COLUMN_MAX_WIDTH + 48, alignSelf: 'center' },
  column: { gap: 16, paddingTop: 8 },
  title: { fontSize: 30, fontWeight: '900' },

  tabs: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  tab: {
    flex: 1,
    minHeight: 44,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  tabText: { fontSize: 15, fontWeight: '800' },

  card: { borderRadius: 24, padding: 18, marginBottom: 3 },
  cardHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 18 },
  cardTitle: { flex: 1, fontSize: 22, fontWeight: '900' },
  cardSub: { fontSize: 13, fontWeight: '800' },

  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, minHeight: 190, marginBottom: 20 },
  podiumGap: { flex: 1 },

  topButton: {
    minHeight: 48,
    borderRadius: 18,
    paddingHorizontal: 18,
    marginTop: 12,
    marginBottom: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topButtonText: { fontSize: 15, fontWeight: '800' },
  lastWeekRow: {
    minHeight: 48,
    borderRadius: 18,
    paddingHorizontal: 18,
    marginBottom: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },

  spotLabel: { fontSize: 13, fontWeight: '900', letterSpacing: 0.78, marginBottom: 12 },

  messageTitle: { fontSize: 20, fontWeight: '900', marginBottom: 6 },
  messageBody: { fontSize: 15, fontWeight: '600', lineHeight: 21 },
  primaryButton: {
    marginTop: 16,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },

  footerBlock: { alignItems: 'center', marginTop: 12, gap: 2 },
  footerNote: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  linkButton: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  linkButtonText: { fontSize: 14, fontWeight: '800', textDecorationLine: 'underline' },

  // Read out by screen readers, never seen.
  liveRegion: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
