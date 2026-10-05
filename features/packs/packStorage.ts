import AsyncStorage from '@react-native-async-storage/async-storage';
import { builtInTeacherCode } from '../../lib/config';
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

const CODE_PATTERN = /^[A-Z0-9-]{4,16}$/;
const ENTRY_JOIN_TIMEOUT_MS = 4000;

// A build with a baked-in code cannot leave it: the whole app is that teacher's Ellie.
export const isTeacherCodeLocked = () => builtInTeacherCode.length > 0;

// A teacher's link (…/?teacher=CODE) on the web.
export const readTeacherCodeFromUrl = (): string | null => {
  try {
    const search = (globalThis as any).window?.location?.search;
    if (typeof search !== 'string') return null;
    const code = normalizePackCode(new URLSearchParams(search).get('teacher') ?? '');
    return CODE_PATTERN.test(code) ? code : null;
  } catch {
    return null;
  }
};

// Runs once at app start, before any screen loads content, so the right Ellie shows first.
//  - Built-in code: adopted straight away, without the network. If the phone is offline on
//    first launch it shows nothing from the default Ellie rather than the wrong teacher's content.
//  - Teacher link: validated like a typed code. A wrong or unreachable link leaves things as they are.
export const applyEntryTeacherCode = async (): Promise<void> => {
  if (isTeacherCodeLocked()) {
    if ((await getActivePackCode()) !== builtInTeacherCode) {
      await setActivePackCode(builtInTeacherCode);
      await resetRemoteCaches();
    }
    // Fill in the teacher's name and fresh content without holding up the launch.
    fetchPackByCode(builtInTeacherCode)
      .then((pack) => {
        if (pack) AsyncStorage.setItem(ACTIVE_PACK_NAME_KEY, pack.name).catch(() => {});
      })
      .catch(() => {});
    return;
  }

  const urlCode = readTeacherCodeFromUrl();
  if (!urlCode || (await getActivePackCode()) === urlCode) return;
  await Promise.race([
    joinClass(urlCode).catch(() => null),
    new Promise((resolve) => setTimeout(resolve, ENTRY_JOIN_TIMEOUT_MS)),
  ]);
};
