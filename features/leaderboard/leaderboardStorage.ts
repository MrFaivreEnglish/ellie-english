import AsyncStorage from '@react-native-async-storage/async-storage';
import { emptySourceTotals, type SeenBoard, type XpSourceId } from './leaderboardLogic';

// What the student saw the last time they opened the weekly board: their week's XP and place.
// The next visit compares against it to show "+40 XP · Grammar" and to play the "you passed
// someone" animation once. Kept per account, so two students on one phone don't share it.

const seenKey = (accountId: string) => `@ellie_leaderboard_seen_v1_${accountId}`;

const SOURCE_IDS: XpSourceId[] = ['grammar', 'vocabulary', 'bonus', 'other'];

const toCount = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

export const loadSeenBoard = async (accountId: string): Promise<SeenBoard | null> => {
  try {
    const raw = await AsyncStorage.getItem(seenKey(accountId));
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.weekStart !== 'string') return null;

    const sources = emptySourceTotals();
    SOURCE_IDS.forEach((id) => {
      sources[id] = toCount(parsed.sources?.[id]);
    });

    return {
      weekStart: parsed.weekStart,
      xp: toCount(parsed.xp),
      sources,
      place: toCount(parsed.place) || null,
    };
  } catch {
    return null;
  }
};

export const saveSeenBoard = async (accountId: string, seen: SeenBoard) => {
  try {
    await AsyncStorage.setItem(seenKey(accountId), JSON.stringify(seen));
  } catch {}
};
