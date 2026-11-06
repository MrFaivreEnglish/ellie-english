import AsyncStorage from '@react-native-async-storage/async-storage';
import { syncXPToCloudIfSignedIn } from '../account/accountStorage';
import type { XpSourceId } from '../leaderboard/leaderboardLogic';
import { DAILY_XP_KEY, recordDailyXp, syncDailyXpToCloud } from './dailyXpStorage';
import { applyDailyXpTaper, REPLAY_XP_FRACTION } from './xpRewards';

const XP_KEY = 'TOTAL_XP';
const DAILY_WORD_XP_PREFIX = 'TYPING_WORD_XP_AWARDED';
const DAILY_ACTIVITY_XP_PREFIX = 'PRACTICE_XP_AWARDED';
const DAILY_PRACTICE_PREFIX = 'DAILY_PRACTICE_ACTIVITY';
const DAILY_GRANTED_XP_PREFIX = 'DAILY_GRANTED_XP';
const stringSetWriteQueues = new Map<string, Promise<void>>();
const pendingStringSetAdds = new Map<string, Set<string>>();

const normalizeXP = (value: number) => {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
};

const todayKey = (prefix: string) => {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');

  return `${prefix}_${year}-${month}-${day}`;
};

const readStringSet = async (key: string) => {
  try {
    const value = await AsyncStorage.getItem(key);
    const parsed = value ? JSON.parse(value) : [];

    return Array.isArray(parsed) ? new Set(parsed.filter((item) => typeof item === 'string')) : new Set<string>();
  } catch {
    return new Set<string>();
  }
};

const getStringSet = async (key: string) => {
  const values = await readStringSet(key);
  const pendingValues = pendingStringSetAdds.get(key);

  if (pendingValues) {
    pendingValues.forEach((value) => values.add(value));
  }

  return values;
};

const addStringSetValue = async (key: string, value: string) => {
  const pendingValues = pendingStringSetAdds.get(key) ?? new Set<string>();
  pendingValues.add(value);
  pendingStringSetAdds.set(key, pendingValues);

  const previousWrite = stringSetWriteQueues.get(key) ?? Promise.resolve();
  const nextWrite = previousWrite.catch(() => {}).then(async () => {
    const values = await readStringSet(key);
    const latestPendingValues = pendingStringSetAdds.get(key);

    if (latestPendingValues) {
      latestPendingValues.forEach((pendingValue) => values.add(pendingValue));
    }

    await AsyncStorage.setItem(key, JSON.stringify([...values]));
  });

  stringSetWriteQueues.set(key, nextWrite);

  const clearQueue = () => {
    if (stringSetWriteQueues.get(key) === nextWrite) {
      stringSetWriteQueues.delete(key);
      pendingStringSetAdds.delete(key);
    }
  };

  nextWrite.then(clearQueue, clearQueue);

  await nextWrite;
};

const getAwardedWordKeysToday = async () => getStringSet(todayKey(DAILY_WORD_XP_PREFIX));
const getAwardedActivityXPKeysToday = async () => getStringSet(todayKey(DAILY_ACTIVITY_XP_PREFIX));

const getPracticeActivityKeysToday = async () => {
  const [activityKeys, awardedWordKeys] = await Promise.all([
    getStringSet(todayKey(DAILY_PRACTICE_PREFIX)),
    getAwardedWordKeysToday(),
  ]);

  awardedWordKeys.forEach((wordKey) => {
    activityKeys.add(`vocabulary:typing:${wordKey}`);
  });

  return activityKeys;
};


export const getXP = async (): Promise<number> => {
  try {
    const value = await AsyncStorage.getItem(XP_KEY);
    return value ? normalizeXP(parseInt(value, 10)) : 0;
  } catch {
    return 0;
  }
};


export const setLocalXP = async (xp: number) => {
  try {
    const nextXP = normalizeXP(xp);
    await AsyncStorage.setItem(XP_KEY, nextXP.toString());
  } catch {}
};

export const setXP = async (xp: number) => {
  try {
    const nextXP = normalizeXP(xp);
    await setLocalXP(nextXP);
    void syncXPToCloudIfSignedIn(nextXP);
  } catch {}
};

const DAILY_RECORD_PREFIXES = [
  DAILY_WORD_XP_PREFIX,
  DAILY_ACTIVITY_XP_PREFIX,
  DAILY_PRACTICE_PREFIX,
  DAILY_GRANTED_XP_PREFIX,
];

// These per-day records are only ever read for today (replay dedupe and the daily soft
// cap), but nothing deleted them, so every practice day left four behind for good.
export const pruneOldDailyXPRecords = async () => {
  try {
    const currentKeys = new Set(DAILY_RECORD_PREFIXES.map(todayKey));
    const allKeys = await AsyncStorage.getAllKeys();
    const staleKeys = allKeys.filter(
      (key) => DAILY_RECORD_PREFIXES.some((prefix) => key.startsWith(`${prefix}_`)) && !currentKeys.has(key)
    );

    if (staleKeys.length > 0) {
      await AsyncStorage.multiRemove(staleKeys);
    }
  } catch {}
};

export const clearLocalXPProgress = async () => {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const progressKeys = allKeys.filter(
      (key) =>
        key === XP_KEY ||
        key.startsWith(`${DAILY_WORD_XP_PREFIX}_`) ||
        key.startsWith(`${DAILY_ACTIVITY_XP_PREFIX}_`) ||
        key.startsWith(`${DAILY_PRACTICE_PREFIX}_`) ||
        key.startsWith(`${DAILY_GRANTED_XP_PREFIX}_`) ||
        key === DAILY_XP_KEY
    );

    pendingStringSetAdds.clear();
    stringSetWriteQueues.clear();

    if (progressKeys.length > 0) {
      await AsyncStorage.multiRemove(progressKeys);
    }
  } catch {}
};


/**
 * Adds XP verbatim. Earning paths should use `grantXP` instead so the day's soft cap
 * applies — this stays for corrections and restores, where a figure is already final.
 * Every gain is also written to the day's log (with `source`, for the leaderboard chip) and
 * copied to the weekly leaderboard.
 */
export const addXP = async (amount: number, source: XpSourceId = 'other'): Promise<number> => {
  if (!Number.isFinite(amount)) return getXP();
  const currentXP = await getXP();
  const newXP = normalizeXP(currentXP + amount);
  await setXP(newXP);

  const gained = newXP - currentXP;
  if (gained > 0) {
    await recordDailyXp(gained, source);
    void syncDailyXpToCloud();
  }

  return newXP;
};

export const getGrantedXPToday = async (): Promise<number> => {
  try {
    const value = await AsyncStorage.getItem(todayKey(DAILY_GRANTED_XP_PREFIX));
    return value ? normalizeXP(parseInt(value, 10)) : 0;
  } catch {
    return 0;
  }
};

/**
 * The single choke point for earned XP: tapers `amount` against what has already been
 * banked today (see DAILY_XP_BANDS), banks the result and returns it. Callers must show
 * the returned figure rather than what they asked for, or the "+N XP" they promised won't
 * match what the student's total actually moved by.
 */
export const grantXP = async (amount: number, source: XpSourceId = 'other'): Promise<number> => {
  const requested = normalizeXP(amount);
  if (requested <= 0) return 0;

  try {
    const grantedToday = await getGrantedXPToday();
    const granted = applyDailyXpTaper(requested, grantedToday);
    if (granted <= 0) return 0;

    await AsyncStorage.setItem(
      todayKey(DAILY_GRANTED_XP_PREFIX),
      `${grantedToday + granted}`
    );
    await addXP(granted, source);
    return granted;
  } catch {
    return 0;
  }
};

/**
 * What `grantXP` would give, without banking anything. `pendingAmount` is XP a caller has
 * already previewed but not yet banked this session, so previewing a batch item by item
 * tapers the batch as a whole instead of restarting from the stored total each time.
 */
export const previewGrantXP = async (amount: number, pendingAmount = 0): Promise<number> => {
  const requested = normalizeXP(amount);
  if (requested <= 0) return 0;

  try {
    const grantedToday = await getGrantedXPToday();
    return applyDailyXpTaper(requested, grantedToday + normalizeXP(pendingAmount));
  } catch {
    return 0;
  }
};

/**
 * Everything needed to price an award without touching storage again: which activities
 * have already paid out today, and how much has been banked toward the day's soft cap.
 * Lets a running in-session total be shown honestly — recomputing per item would mean a
 * storage read on every answer, and showing the undiscounted figure means the number the
 * student watched climbing isn't the number they're given at the end.
 */
export const getDailyXPSnapshot = async (): Promise<{
  awardedActivityKeys: Set<string>;
  grantedToday: number;
}> => {
  const [awardedActivityKeys, grantedToday] = await Promise.all([
    getAwardedActivityXPKeysToday(),
    getGrantedXPToday(),
  ]);

  return { awardedActivityKeys, grantedToday };
};

export const hasWordXpAwardedToday = async (wordKey: string): Promise<boolean> => {
  const awardedKeys = await getAwardedWordKeysToday();
  return awardedKeys.has(wordKey);
};

export const getTodayPracticedWordCount = async (): Promise<number> => {
  const awardedKeys = await getAwardedWordKeysToday();
  return awardedKeys.size;
};

export const getTodayPracticeCount = async (): Promise<number> => {
  const activityKeys = await getPracticeActivityKeysToday();
  return activityKeys.size;
};

export const markPracticeActivityToday = async (activityKey: string) => {
  const normalizedKey = activityKey.trim();
  if (!normalizedKey) return;

  try {
    const storageKey = todayKey(DAILY_PRACTICE_PREFIX);
    await addStringSetValue(storageKey, normalizedKey);
  } catch {}
};

export const awardActivityXPOnceToday = async (
  activityKey: string,
  amount: number,
  replayFraction: number = REPLAY_XP_FRACTION,
  source: XpSourceId = 'other'
): Promise<number> => {
  const normalizedKey = activityKey.trim();
  const normalizedAmount = normalizeXP(amount);
  if (!normalizedKey) return 0;

  await markPracticeActivityToday(normalizedKey);
  if (normalizedAmount <= 0) return 0;

  try {
    const storageKey = todayKey(DAILY_ACTIVITY_XP_PREFIX);
    const awardedKeys = await getAwardedActivityXPKeysToday();

    // Already earned full XP for this today — give a smaller replay reward instead of
    // nothing, so redoing an exercise still feels worthwhile.
    if (awardedKeys.has(normalizedKey)) {
      return grantXP(Math.round(normalizedAmount * replayFraction), source);
    }

    await addStringSetValue(storageKey, normalizedKey);
    return grantXP(normalizedAmount, source);
  } catch {
    return 0;
  }
};

/**
 * What awardActivityXPOnceToday would return, without awarding anything or marking the
 * activity as practised. Lets a session total be shown accurately before the student
 * claims it — the amount is reduced for activities already done today and by the day's
 * soft cap, neither of which is knowable from the session alone. `pendingAmount` carries
 * the running total of everything already previewed for this session, so previewing a
 * batch item by item tapers the batch as a whole.
 */
export const previewActivityXPOnceToday = async (
  activityKey: string,
  amount: number,
  replayFraction: number = REPLAY_XP_FRACTION,
  pendingAmount = 0
): Promise<number> => {
  const normalizedKey = activityKey.trim();
  const normalizedAmount = normalizeXP(amount);
  if (!normalizedKey || normalizedAmount <= 0) return 0;

  try {
    const awardedKeys = await getAwardedActivityXPKeysToday();
    const beforeTaper = awardedKeys.has(normalizedKey)
      ? Math.round(normalizedAmount * replayFraction)
      : normalizedAmount;

    return previewGrantXP(beforeTaper, pendingAmount);
  } catch {
    return 0;
  }
};

export const markWordXpAwardedToday = async (wordKey: string) => {
  try {
    await addStringSetValue(todayKey(DAILY_WORD_XP_PREFIX), wordKey);
    await markPracticeActivityToday(`vocabulary:typing:${wordKey}`);
  } catch {}
};
