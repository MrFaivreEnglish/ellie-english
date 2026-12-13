import AsyncStorage from '@react-native-async-storage/async-storage';
import { forgetLeaderboardCache, getSignedInAccountIdIfSignedIn, upsertDailyXpIfSignedIn } from '../account/accountStorage';
import { emptySourceTotals, type SourceTotals, type XpSourceId } from '../leaderboard/leaderboardLogic';
import { getCurrentWeekKeys, toDateKey } from './dailyGoal';

// How much XP was earned on each day, and from where. The weekly leaderboard is built from this
// (the days are copied to Supabase), and the "+40 XP · Grammar" chip reads the per-source split.
// Only recent days are kept: the board looks at this week, and last week's results need last week.

export const DAILY_XP_KEY = '@ellie_daily_xp_v1';
const MAX_TRACKED_DAYS = 14;

export type DailyXpRecord = SourceTotals & { total: number };
export type DailyXpLog = Record<string, DailyXpRecord>;

const SOURCE_IDS: XpSourceId[] = ['grammar', 'vocabulary', 'bonus', 'other'];

const toCount = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

export const getDailyXpLog = async (): Promise<DailyXpLog> => {
  try {
    const raw = await AsyncStorage.getItem(DAILY_XP_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const log: DailyXpLog = {};
    Object.entries(parsed as Record<string, any>).forEach(([day, value]) => {
      if (!value || typeof value !== 'object') return;
      const record: DailyXpRecord = { ...emptySourceTotals(), total: toCount(value.total) };
      SOURCE_IDS.forEach((id) => {
        record[id] = toCount(value[id]);
      });
      if (record.total > 0) log[day] = record;
    });
    return log;
  } catch {
    return {};
  }
};

let writeQueue: Promise<void> = Promise.resolve();

const writeDailyXp = async (amount: number, source: XpSourceId, now: Date) => {
  try {
    const log = await getDailyXpLog();
    const today = toDateKey(now);
    const record = log[today] ?? { ...emptySourceTotals(), total: 0 };
    const kept = Object.entries({
      ...log,
      [today]: { ...record, total: record.total + amount, [source]: record[source] + amount },
    })
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-MAX_TRACKED_DAYS);
    await AsyncStorage.setItem(DAILY_XP_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {}
};

// Called from addXP, the one place all earned XP goes through. Calls are queued because each is a
// read-modify-write and a finished game can bank XP twice in quick succession.
export const recordDailyXp = (amount: number, source: XpSourceId = 'other', now = new Date()): Promise<void> => {
  const whole = Math.floor(amount);
  if (!Number.isFinite(whole) || whole <= 0) return writeQueue;

  writeQueue = writeQueue.then(() => writeDailyXp(whole, source, now), () => writeDailyXp(whole, source, now));
  return writeQueue;
};

const toRecord = (value: unknown): DailyXpRecord | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const record: DailyXpRecord = { ...emptySourceTotals(), total: toCount(raw.total) };
  SOURCE_IDS.forEach((id) => {
    record[id] = toCount(raw[id]);
  });
  return record;
};

export const getDailyXpRecord = async (day: string): Promise<DailyXpRecord | null> => {
  const log = await getDailyXpLog();
  return log[day] ?? null;
};

// Brings in a day's figures saved from another device (restored at sign-in). Each figure keeps
// the larger of the two, so restoring twice never double-counts and never lowers a day.
export const mergeDailyXpRecord = (day: string, incoming: unknown): Promise<void> => {
  const cloud = toRecord(incoming);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !cloud || cloud.total <= 0) return writeQueue;

  const merge = async () => {
    try {
      const log = await getDailyXpLog();
      const local = log[day] ?? { ...emptySourceTotals(), total: 0 };
      const merged: DailyXpRecord = { ...local, total: Math.max(local.total, cloud.total) };
      SOURCE_IDS.forEach((id) => {
        merged[id] = Math.max(local[id], cloud[id]);
      });
      const kept = Object.entries({ ...log, [day]: merged })
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-MAX_TRACKED_DAYS);
      await AsyncStorage.setItem(DAILY_XP_KEY, JSON.stringify(Object.fromEntries(kept)));
    } catch {}
  };

  writeQueue = writeQueue.then(merge, merge);
  return writeQueue;
};

export type WeekXp ={ weekStart: string; xp: number; sources: SourceTotals };

export const getWeekXp = async (now = new Date()): Promise<WeekXp> => {
  const { keys } = getCurrentWeekKeys(now);
  const log = await getDailyXpLog();
  const sources = emptySourceTotals();
  let xp = 0;

  keys.forEach((key) => {
    const record = log[key];
    if (!record) return;
    xp += record.total;
    SOURCE_IDS.forEach((id) => {
      sources[id] += record[id];
    });
  });

  return { weekStart: keys[0], xp, sources };
};

export const getRecentDailyXp = async (now = new Date()): Promise<Array<{ day: string; xp: number }>> => {
  const log = await getDailyXpLog();
  // From last week's Monday: a student who first opens Ellie late in the week still gets all of
  // last week counted in its results. The server takes the same window and skips anything older.
  const { keys } = getCurrentWeekKeys(now);
  const [year, month, day] = keys[0].split('-').map(Number);
  const oldestKey = toDateKey(new Date(year, month - 1, day - 7));

  return Object.entries(log)
    .filter(([day]) => day >= oldestKey)
    .map(([day, record]) => ({ day, xp: record.total }));
};

// Copies the recent days to Supabase. Safe to call as often as you like (a day's total is simply
// written again) and silent when nobody is signed in or the network is down: the next call, or
// opening the leaderboard, catches up.
// What was last sent for which account: the same days again are not sent (opening the weekly board or
// Home's week results would otherwise send them each time).
const DAILY_XP_SENT_KEY = '@ellie_daily_xp_sent_v1';

export const syncDailyXpToCloud = async () => {
  try {
    const days = await getRecentDailyXp();
    if (days.length === 0) return;
    const accountId = await getSignedInAccountIdIfSignedIn();
    if (!accountId) return;
    const signature = `${accountId}|${JSON.stringify(days)}`;
    if ((await AsyncStorage.getItem(DAILY_XP_SENT_KEY)) === signature) return;
    const sent = await upsertDailyXpIfSignedIn(days);
    if (sent == null) return;
    await AsyncStorage.setItem(DAILY_XP_SENT_KEY, signature);
    forgetLeaderboardCache();
  } catch {}
};

export const clearDailyXpLog = async () => {
  try {
    await AsyncStorage.removeItem(DAILY_XP_KEY);
    await AsyncStorage.removeItem(DAILY_XP_SENT_KEY);
  } catch {}
};
