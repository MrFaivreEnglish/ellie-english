import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  fetchPackByCode,
  getActivePackCode,
  defaultPackSettings,
  getLiveContentSnapshot,
  normalizePackCode,
  type PackSettings,
  setActivePackCode,
} from '../lessons/liveContentStorage';
import { clearRemoteChapterLinkCache } from '../lessons/chapterLinkStorage';
import { clearRemoteVocabularyLessonsCache } from '../lessons/customLessonStorage';

const ACTIVE_PACK_NAME_KEY = '@ellie_active_pack_name_v1';

export type ActivePack = {
  code: string;
  name: string;
};

export type JoinClassResult =
  | { ok: true; pack: ActivePack }
  | { ok: false; reason: 'empty' | 'not-found' | 'network' };

export const getActivePack = async (): Promise<ActivePack | null> => {
  const code = await getActivePackCode();
  if (!code) return null;
  let name = '';
  try {
    name = (await AsyncStorage.getItem(ACTIVE_PACK_NAME_KEY)) ?? '';
  } catch {}
  return { code, name };
};

// null = default Ellie, every bundled lesson. An array = only those library lessons.
export const getActiveLibraryVocabIds = async (): Promise<string[] | null> => {
  const code = await getActivePackCode();
  if (!code) return null;
  const snapshot = await getLiveContentSnapshot();
  // A joined class whose content is not loaded yet shows nothing from the library, not everything.
  return snapshot?.payload.libraryVocabIds ?? [];
};

export type ActivePackSettings = PackSettings & { name: string };

// What the joined class's teacher customised. Default Ellie (no class) gets no customisation.
export const getActivePackSettings = async (): Promise<ActivePackSettings | null> => {
  const pack = await getActivePack();
  if (!pack) return null;
  const snapshot = await getLiveContentSnapshot();
  return { name: pack.name, ...(snapshot?.payload.settings ?? defaultPackSettings()) };
};

// Per-class caches and the default content must never mix, so both are cleared on every switch.
const resetRemoteCaches = async () => {
  await Promise.all([
    clearRemoteVocabularyLessonsCache().catch(() => {}),
    clearRemoteChapterLinkCache().catch(() => {}),
  ]);
};

export const joinClass = async (rawCode: string): Promise<JoinClassResult> => {
  const code = normalizePackCode(rawCode);
  if (!code) return { ok: false, reason: 'empty' };

  let pack;
  try {
    pack = await fetchPackByCode(code);
  } catch {
    return { ok: false, reason: 'network' };
  }
  if (!pack) return { ok: false, reason: 'not-found' };

  await setActivePackCode(code);
  await resetRemoteCaches();
  try {
    await AsyncStorage.setItem(ACTIVE_PACK_NAME_KEY, pack.name);
  } catch {}
  await getLiveContentSnapshot({ forceRefresh: true });
  return { ok: true, pack: { code, name: pack.name } };
};

export const leaveClass = async () => {
  await setActivePackCode(null);
  await resetRemoteCaches();
  try {
    await AsyncStorage.removeItem(ACTIVE_PACK_NAME_KEY);
  } catch {}
  await getLiveContentSnapshot({ forceRefresh: true });
};
