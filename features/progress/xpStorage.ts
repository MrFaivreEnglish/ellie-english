import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  acknowledgeXpReset,
  fetchAccountXpStateIfSignedIn,
  queueCloudUploadJobIfSignedIn,
  syncProgressItemToCloudIfSignedIn,
  syncXPToCloudIfSignedIn,
  type CloudProgressItem,
} from '../account/accountStorage';
import type { XpSourceId } from '../leaderboard/leaderboardLogic';
import { clearDailyXpLog, DAILY_XP_KEY, getDailyXpRecord, mergeDailyXpRecord, recordDailyXp, syncDailyXpToCloud } from './dailyXpStorage';
import { FULL_XP_SPACING_DAYS, priceSessionXp, type SessionXpItem } from './xpRewards';

const XP_KEY = 'TOTAL_XP';
const DAILY_WORD_XP_PREFIX = 'TYPING_WORD_XP_AWARDED';
const DAILY_ACTIVITY_XP_PREFIX = 'PRACTICE_XP_AWARDED';
const DAILY_PRACTICE_PREFIX = 'DAILY_PRACTICE_ACTIVITY';
// Keys of the retired daily cap that may still be on a device; deleted with the rest.
const RETIRED_DAILY_PREFIXES = ['DAILY_GRANTED_XP'];
const stringSetWriteQueues = new Map<string, Promise<void>>();
const pendingStringSetAdds = new Map<string, Set<string>>();

const normalizeXP = (value: number) => {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
};

const dayKey = (prefix: string, daysAgo = 0) => {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');

  return `${prefix}_${year}-${month}-${day}`;
};

const todayKey = (prefix: string) => dayKey(prefix, 0);

// Today and the days before it whose full payouts still count (see FULL_XP_SPACING_DAYS).
const spacingDayOffsets = () => Array.from({ length: Math.max(1, FULL_XP_SPACING_DAYS) }, (_, index) => index);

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

// Adds many values in one write (restoring from the cloud can bring back hundreds).
const addStringSetValues = async (key: string, values: string[]) => {
  if (values.length === 0) return;
  const previousWrite = stringSetWriteQueues.get(key) ?? Promise.resolve();
  await previousWrite.catch(() => {});
  const current = await getStringSet(key);
  values.forEach((value) => current.add(value));
  await AsyncStorage.setItem(key, JSON.stringify([...current]));
};

const getAwardedWordKeysToday = async () => getStringSet(todayKey(DAILY_WORD_XP_PREFIX));

const getRecentStringSet = async (prefix: string) => {
  const sets = await Promise.all(spacingDayOffsets().map((daysAgo) => getStringSet(dayKey(prefix, daysAgo))));
  const all = new Set<string>();
  sets.forEach((set) => set.forEach((value) => all.add(value)));
  return all;
};

// What already paid full XP within the spacing window: those pay the replay share.
const getActivityKeysPaidRecently = () => getRecentStringSet(DAILY_ACTIVITY_XP_PREFIX);
const getWordKeysPaidRecently = () => getRecentStringSet(DAILY_WORD_XP_PREFIX);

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
];

// The full-payout records are read for the spacing window, the others only for today; older
// ones are deleted, or every practice day would leave four behind for good.
export const pruneOldDailyXPRecords = async () => {
  try {
    const currentKeys = new Set([
      ...DAILY_RECORD_PREFIXES.map(todayKey),
      ...[DAILY_WORD_XP_PREFIX, DAILY_ACTIVITY_XP_PREFIX].flatMap((prefix) =>
        spacingDayOffsets().map((daysAgo) => dayKey(prefix, daysAgo))
      ),
    ]);
    const allKeys = await AsyncStorage.getAllKeys();
    const staleKeys = allKeys.filter(
      (key) =>
        [...DAILY_RECORD_PREFIXES, ...RETIRED_DAILY_PREFIXES].some((prefix) => key.startsWith(`${prefix}_`)) &&
        !currentKeys.has(key)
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
        RETIRED_DAILY_PREFIXES.some((prefix) => key.startsWith(`${prefix}_`)) ||
        key === DAILY_XP_KEY
    );

    pendingStringSetAdds.clear();
    stringSetWriteQueues.clear();
    lastPullAt = 0;

    if (progressKeys.length > 0) {
      await AsyncStorage.multiRemove(progressKeys);
    }
  } catch {}
};


/**
 * Adds XP verbatim. Earning paths go through the batch functions below, which price
 * replays, this stays for corrections and restores, where a figure is already final.
 * Every gain is also written to the day's log (with `source`, for the leaderboard chip) and
 * copied to the weekly leaderboard.
 */
export const addXP = async (amount: number, source: XpSourceId = 'other'): Promise<number> => {
  if (!Number.isFinite(amount)) return getXP();
  await pullAccountXpState();
  const currentXP = await getXP();
  const newXP = normalizeXP(currentXP + amount);
  await setXP(newXP);

  const gained = newXP - currentXP;
  if (gained > 0) {
    await recordDailyXp(gained, source);
    void queueCloudUploadJobIfSignedIn('daily-xp', syncDailyXpToCloud);
  }

  return newXP;
};

/**
 * Banks an already-priced amount. Earning paths price a session with the batch functions
 * below (replay share per item, perfect bonus on the whole) and end up here; callers show
 * the returned figure.
 */
export const grantXP = async (amount: number, source: XpSourceId = 'other'): Promise<number> => {
  if (normalizeXP(amount) <= 0) return 0;
  await pullAccountXpState({ force: true });
  return bankXP(amount, source);
};

const bankXP = async (amount: number, source: XpSourceId): Promise<number> => {
  const granted = normalizeXP(amount);
  if (granted <= 0) return 0;

  try {
    await addXP(granted, source);
    void syncXpDayToCloud();
    return granted;
  } catch {
    return 0;
  }
};

/**
 * Which activities already paid full XP within the spacing window, read once so a running
 * in-session total can show replays at their share without a storage read per item.
 */
export const getDailyXPSnapshot = async (): Promise<{ awardedActivityKeys: Set<string> }> => {
  await pullAccountXpState();
  return { awardedActivityKeys: await getActivityKeysPaidRecently() };
};

// True when the word paid full XP within the spacing window (the name predates the window).
export const hasWordXpAwardedToday = async (wordKey: string): Promise<boolean> => {
  await pullAccountXpState();
  const awardedKeys = await getWordKeysPaidRecently();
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

export type SessionXpOptions = { perfect?: boolean };

// Prices a batch against what already paid full. A key repeated inside the batch (a Game
// Mode restart, the same pair matched again) is a replay from its second appearance on.
const priceBatch = <T extends { amount: number }>(
  items: T[],
  keyOf: (item: T) => string,
  paidKeys: Set<string>,
  perfect: boolean
) => {
  const seen = new Set<string>();
  const payFull: string[] = [];
  const priced: SessionXpItem[] = [];

  for (const item of items) {
    const key = keyOf(item).trim();
    const amount = normalizeXP(item.amount);
    if (!key || amount <= 0) continue;
    const replay = paidKeys.has(key) || seen.has(key);
    if (!replay) payFull.push(key);
    seen.add(key);
    priced.push({ amount, replay });
  }

  return { total: priceSessionXp(priced, perfect), payFull };
};

/** One activity (a Rush round): full the first time in the spacing window, the replay share after. */
export const awardActivityXPOnceToday = async (
  activityKey: string,
  amount: number,
  source: XpSourceId = 'other'
): Promise<number> => {
  const normalizedKey = activityKey.trim();
  if (!normalizedKey) return 0;

  await markPracticeActivityToday(normalizedKey);
  if (normalizeXP(amount) <= 0) return 0;

  return awardActivityXPBatch([{ activityKey: normalizedKey, amount }], { source });
};

/** What awardActivityXPOnceToday would give, without awarding or marking anything. */
export const previewActivityXPOnceToday = (activityKey: string, amount: number): Promise<number> =>
  previewActivityXPBatch([{ activityKey, amount }]);

export const markWordXpAwardedToday = async (wordKey: string) => {
  try {
    await addStringSetValue(todayKey(DAILY_WORD_XP_PREFIX), wordKey);
    await markPracticeActivityToday(`vocabulary:typing:${wordKey}`);
  } catch {}
};

// Today's XP state travels with the account. Without it, signing in on another phone (or
// signing out and back in) started the day from nothing: the replay share reset, so the
// same exercises paid full XP again. One cloud row holds which activities and typed words
// have already paid out, and the day's leaderboard figures; sign-in merges it back (union
// of keys, larger figures).
export const XP_DAY_CLOUD_KEY = 'xp_day';

const currentDateKey = () => todayKey('').slice(1);

const toStringList = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.length > 0) : [];

export const getXpDayCloudItems = async (): Promise<CloudProgressItem[]> => {
  const day = currentDateKey();
  const [record, paidDays] = await Promise.all([
    getDailyXpRecord(day),
    Promise.all(
      spacingDayOffsets().map(async (daysAgo) => {
        const [activityKeys, wordKeys] = await Promise.all([
          getStringSet(dayKey(DAILY_ACTIVITY_XP_PREFIX, daysAgo)),
          getStringSet(dayKey(DAILY_WORD_XP_PREFIX, daysAgo)),
        ]);
        return [dayKey('', daysAgo).slice(1), { activityKeys: [...activityKeys], wordKeys: [...wordKeys] }] as const;
      })
    ),
  ]);

  const paid = Object.fromEntries(
    paidDays.filter(([, keys]) => keys.activityKeys.length > 0 || keys.wordKeys.length > 0)
  );
  if (Object.keys(paid).length === 0 && !record) return [];

  return [
    {
      type: 'achievement',
      itemKey: XP_DAY_CLOUD_KEY,
      value: {
        day,
        // Full payouts per day, for the spacing window: { "2026-11-11": { activityKeys, wordKeys } }
        paid,
        record: record ?? undefined,
      },
    },
  ];
};

export const mergeXpDayCloudItems = async (items: CloudProgressItem[]) => {
  const item = items.find((candidate) => candidate.type === 'achievement' && candidate.itemKey === XP_DAY_CLOUD_KEY);
  const value = item?.value as Record<string, unknown> | undefined;
  if (!value) return;

  try {
    // Full payouts of every day still inside the spacing window, even from a row written on
    // an earlier day; older days no longer matter.
    const paid = value.paid && typeof value.paid === 'object' ? (value.paid as Record<string, any>) : {};
    for (const daysAgo of spacingDayOffsets()) {
      const date = dayKey('', daysAgo).slice(1);
      const keys = paid[date];
      if (!keys || typeof keys !== 'object') continue;
      const activityKeys = toStringList(keys.activityKeys);
      await addStringSetValues(dayKey(DAILY_ACTIVITY_XP_PREFIX, daysAgo), activityKeys);
      await addStringSetValues(dayKey(DAILY_WORD_XP_PREFIX, daysAgo), toStringList(keys.wordKeys));
      if (daysAgo === 0) await addStringSetValues(todayKey(DAILY_PRACTICE_PREFIX), activityKeys);
    }

    // Today's leaderboard figures only come from a row written today.
    if (value.day !== currentDateKey()) return;

    await mergeDailyXpRecord(currentDateKey(), value.record);
  } catch {}
};

export const syncXpDayToCloud = async () => {
  try {
    const [item] = await getXpDayCloudItems();
    if (item) await syncProgressItemToCloudIfSignedIn(item);
  } catch {}
};

// Several phones on one account share one total and one day: before XP is priced or given, the
// phone brings in what the account already has (total, what already paid out),
// then adds its own on top and sends it back (setXP, syncXpDayToCloud). A fresh pull is forced
// when XP is actually given; previews reuse one taken in the last 2 minutes. Offline, the
// phone carries on with its own figures and catches up at the next pull.
const PULL_FRESH_MS = 120_000;
// A forced pull still reuses one from the last 10 seconds: a matching claim banks pair by
// pair, and fetching once per pair would make a 20-pair claim 20 network round trips. Another
// phone's gains take that long to be uploaded anyway (see flushQueuedCloudUploads).
const FORCED_PULL_FRESH_MS = 10_000;
let lastPullAt = 0;
let pullInFlight: Promise<void> | null = null;

export const pullAccountXpState = async ({ force = false }: { force?: boolean } = {}): Promise<void> => {
  if (pullInFlight) return pullInFlight;
  if (Date.now() - lastPullAt < (force ? FORCED_PULL_FRESH_MS : PULL_FRESH_MS)) return;

  pullInFlight = (async () => {
    try {
      const state = await fetchAccountXpStateIfSignedIn(XP_DAY_CLOUD_KEY);
      if (!state) return;
      if (state.pendingXpResetAt) {
        await takeOwnerXpReset(state.xp, state.pendingXpResetAt);
        return;
      }
      if (state.xp > (await getXP())) await setLocalXP(state.xp);
      if (state.xpDayItem) await mergeXpDayCloudItems([state.xpDayItem]);
    } catch {
    } finally {
      lastPullAt = Date.now();
      pullInFlight = null;
    }
  })();

  return pullInFlight;
};

// The owner reset this account's XP from Studio: the phone drops its own total and recent days (or the next sync
// would send them back up) and takes the account's, then tells the server so its XP counts again.
export const takeOwnerXpReset = async (accountXp: number, resetAt: string) => {
  await setLocalXP(accountXp);
  await clearDailyXpLog();
  await acknowledgeXpReset(resetAt);
};

export type ActivityXpItem = { activityKey: string; amount: number };

/** Whether this activity paid full XP within the spacing window (on any device of the account). */
// Read on the phone only, for the XP shown after an answer: the lesson's XP is priced again when it
// is banked (awardActivityXPBatch), after a pull from the account.
export const hasActivityXpAwardedToday = async (activityKey: string): Promise<boolean> => {
  const key = activityKey.trim();
  if (!key) return false;
  return (await getActivityKeysPaidRecently()).has(key);
};

/**
 * What claiming these items would give, without awarding anything: each is full price
 * unless it paid full within the spacing window (or earlier in the batch), the replay share
 * otherwise, then the perfect bonus on the whole session (see priceSessionXp).
 */
export const previewActivityXPBatch = async (
  items: ActivityXpItem[],
  { perfect = false }: SessionXpOptions = {}
): Promise<number> => {
  try {
    await pullAccountXpState();
    const paid = await getActivityKeysPaidRecently();
    return priceBatch(items, (item) => item.activityKey, paid, perfect).total;
  } catch {
    return 0;
  }
};

/** Banks the batch (see previewActivityXPBatch), marks what paid full, and returns what was banked. */
export const awardActivityXPBatch = async (
  items: ActivityXpItem[],
  { perfect = false, source = 'other' }: SessionXpOptions & { source?: XpSourceId } = {}
): Promise<number> => {
  try {
    // One write per record, not one per item.
    await addStringSetValues(
      todayKey(DAILY_PRACTICE_PREFIX),
      items.map((item) => item.activityKey.trim()).filter(Boolean)
    );
    await pullAccountXpState({ force: true });
    const paid = await getActivityKeysPaidRecently();
    const { total, payFull } = priceBatch(items, (item) => item.activityKey, paid, perfect);
    await addStringSetValues(todayKey(DAILY_ACTIVITY_XP_PREFIX), payFull);
    return bankXP(total, source);
  } catch {
    return 0;
  }
};

export type TypingXpItem = { wordKey: string; amount: number };

/** Typing's batch: words keep their own paid record (see markWordXpAwardedToday). */
export const previewTypingXPBatch = async (
  items: TypingXpItem[],
  { perfect = false }: SessionXpOptions = {}
): Promise<number> => {
  try {
    await pullAccountXpState();
    const paid = await getWordKeysPaidRecently();
    return priceBatch(items, (item) => item.wordKey, paid, perfect).total;
  } catch {
    return 0;
  }
};

export const awardTypingXPBatch = async (
  items: TypingXpItem[],
  { perfect = false, source = 'vocabulary' }: SessionXpOptions & { source?: XpSourceId } = {}
): Promise<number> => {
  try {
    await pullAccountXpState({ force: true });
    const paid = await getWordKeysPaidRecently();
    const { total, payFull } = priceBatch(items, (item) => item.wordKey, paid, perfect);
    // Same marks as markWordXpAwardedToday, written once for the whole session.
    await addStringSetValues(todayKey(DAILY_WORD_XP_PREFIX), payFull);
    await addStringSetValues(
      todayKey(DAILY_PRACTICE_PREFIX),
      payFull.map((key) => `vocabulary:typing:${key}`)
    );
    return bankXP(total, source);
  } catch {
    return 0;
  }
};
