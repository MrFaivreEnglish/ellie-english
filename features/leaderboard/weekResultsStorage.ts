import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchWeekResults } from '../account/accountStorage';
import { syncDailyXpToCloud } from '../progress/dailyXpStorage';
import { parseWeekResults, type WeekResults } from './weekResultsLogic';

// The last finished week whose results the student has been shown, per account, so the screen
// never opens twice for the same week.
const seenKey = (accountId: string) => `@ellie_week_results_seen_v1_${accountId}`;

export const loadSeenResultsWeek = async (accountId: string): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(seenKey(accountId));
  } catch {
    return null;
  }
};

export const saveSeenResultsWeek = async (accountId: string, weekStart: string) => {
  try {
    await AsyncStorage.setItem(seenKey(accountId), weekStart);
  } catch {}
};

// Results are frozen once a week closes, so one answer per account and day is enough (Home asks on opening,
// the leaderboard asks for its "Last week" row). It is kept on the phone too, so opening the app again the
// same day does not ask again.
type CachedWeekResults = { accountId: string; askedOn: string; results: WeekResults | null };
let cached: CachedWeekResults | null = null;
const storedKey = (accountId: string) => `@ellie_week_results_answer_v1_${accountId}`;

const readStored = async (accountId: string): Promise<CachedWeekResults | null> => {
  try {
    const raw = await AsyncStorage.getItem(storedKey(accountId));
    const value = raw ? JSON.parse(raw) : null;
    return value && value.accountId === accountId && typeof value.askedOn === 'string' ? value : null;
  } catch {
    return null;
  }
};

const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
};

export const loadWeekResults = async (accountId: string): Promise<WeekResults | null> => {
  if (cached && cached.accountId === accountId && cached.askedOn === todayKey()) return cached.results;
  const stored = await readStored(accountId);
  if (stored && stored.askedOn === todayKey()) {
    cached = stored;
    return stored.results;
  }
  // Late XP from the end of last week reaches the server before the week is frozen.
  await syncDailyXpToCloud();
  const results = parseWeekResults(await fetchWeekResults());
  cached = { accountId, askedOn: todayKey(), results };
  try {
    await AsyncStorage.setItem(storedKey(accountId), JSON.stringify(cached));
  } catch {}
  return results;
};

export const forgetWeekResultsCache = () => {
  cached = null;
};
