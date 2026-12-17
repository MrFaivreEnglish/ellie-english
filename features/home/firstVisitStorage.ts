import AsyncStorage from '@react-native-async-storage/async-storage';
import { setFirstVisitDay } from '../shared/lessonHighlights';

const KEY = 'ellie_first_visit_seen_v1';
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

// The day of the first visit. Older installs stored '1' and get null, so nothing changes for them.
export async function getFirstVisitDay(): Promise<string | null> {
  try {
    const stored = await AsyncStorage.getItem(KEY);
    if (stored === null) return localToday();
    return DAY_KEY.test(stored) ? stored : null;
  } catch {
    return null;
  }
}

export async function checkAndMarkFirstVisit(): Promise<boolean> {
  try {
    const seen = await AsyncStorage.getItem(KEY);
    if (seen) {
      if (DAY_KEY.test(seen)) setFirstVisitDay(seen);
      return false;
    }
    const today = localToday();
    setFirstVisitDay(today);
    await AsyncStorage.setItem(KEY, today);
    return true;
  } catch {
    return false;
  }
}
