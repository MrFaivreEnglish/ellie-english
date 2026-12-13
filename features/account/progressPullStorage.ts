// Opening the app brings in the account's progress from Supabase. The whole of it comes once a day (and at
// sign-in); other launches ask only for what was uploaded since the last time, which is usually nothing, so
// a launch costs a few bytes instead of every learnt word. The merge only adds, so a partial answer is safe.
//
// Items carry the time the uploading phone gave them, so the "since" reaches an hour further back than the
// last pull, in case that phone's clock was behind.
import AsyncStorage from '@react-native-async-storage/async-storage';

const keyFor = (accountId: string) => `@ellie_progress_pull_v1:${accountId}`;
export const PROGRESS_PULL_CLOCK_MARGIN_MS = 60 * 60 * 1000;

type PullRecord = { lastPullAt: number; fullPullDay: string };

export const localDayKey = (time: number) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
};

// The ISO time to ask from, or null for a full pull.
export const progressPullSince = (record: PullRecord | null, now = Date.now()): string | null => {
  if (!record || record.fullPullDay !== localDayKey(now)) return null;
  if (!Number.isFinite(record.lastPullAt) || record.lastPullAt <= 0 || record.lastPullAt > now) return null;
  return new Date(record.lastPullAt - PROGRESS_PULL_CLOCK_MARGIN_MS).toISOString();
};

const readRecord = async (accountId: string): Promise<PullRecord | null> => {
  try {
    const raw = await AsyncStorage.getItem(keyFor(accountId));
    const value = raw ? JSON.parse(raw) : null;
    return value && typeof value.lastPullAt === 'number' && typeof value.fullPullDay === 'string' ? value : null;
  } catch {
    return null;
  }
};

export const getProgressPullSince = async (accountId: string, now = Date.now()) =>
  progressPullSince(await readRecord(accountId), now);

// startedAt is when the request left: anything uploaded while it ran is asked for again next time.
export const markProgressPulled = async (accountId: string, startedAt: number, full: boolean) => {
  try {
    const previous = await readRecord(accountId);
    const record: PullRecord = {
      lastPullAt: startedAt,
      fullPullDay: full ? localDayKey(startedAt) : previous?.fullPullDay ?? '',
    };
    await AsyncStorage.setItem(keyFor(accountId), JSON.stringify(record));
  } catch {}
};
