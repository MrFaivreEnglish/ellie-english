import AsyncStorage from '@react-native-async-storage/async-storage';
import { setFirstVisitDay } from '../shared/lessonHighlights';

const KEY = 'ellie_first_visit_seen_v1';

export async function checkAndMarkFirstVisit(): Promise<boolean> {
  try {
    const seen = await AsyncStorage.getItem(KEY);
    if (seen) {
      // Older installs stored '1' and keep every badge.
      if (/^\d{4}-\d{2}-\d{2}$/.test(seen)) setFirstVisitDay(seen);
      return false;
    }
    const today = new Date().toISOString().slice(0, 10);
    setFirstVisitDay(today);
    await AsyncStorage.setItem(KEY, today);
    return true;
  } catch {
    return false;
  }
}
