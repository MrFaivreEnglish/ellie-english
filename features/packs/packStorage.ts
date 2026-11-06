import AsyncStorage from '@react-native-async-storage/async-storage';
import { builtInTeacherCode, supabaseAnonKey, supabaseUrl, teacherFeaturesEnabled } from '../../lib/config';
import { getSignedInAccountIdIfSignedIn } from '../account/accountStorage';
import {
  ACTIVE_PACK_NAME_KEY,
  fetchPackByCode,
  getActivePackCode,
  defaultPackSettings,
  getLiveContentSnapshot,
  normalizePackCode,
  type PackSettings,
  setActivePackCode,
} from '../lessons/liveContentStorage';
import { clearRemoteChapterLinkCache } from '../lessons/chapterLinkStorage';
import { getOwnerOnlyLessons, noOwnerOnly } from './ownerOnlyStorage';
import { clearRemoteVocabularyLessonsCache } from '../lessons/customLessonStorage';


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
  const picked = snapshot?.payload.libraryVocabIds ?? [];
  // Lessons the owner keeps for the original Ellie never reach a class, even if the teacher had picked them.
  const { vocabulary: keptBack } = await getOwnerOnlyLessons().catch(() => noOwnerOnly());
  return keptBack.length ? picked.filter((id) => !keptBack.includes(id)) : picked;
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

// True when the web address carries a teacher parameter, whatever its value.
export const urlHasTeacherParam = (): boolean => {
  try {
    const search = (globalThis as any).window?.location?.search;
    return typeof search === 'string' && new URLSearchParams(search).has('teacher');
  } catch {
    return false;
  }
};

// While teacher features are off, an address like …/?teacher=CODE must lead nowhere: the app shows a
// plain "link not available" page instead of opening as if nothing had been asked.
export const isTeacherLinkBlocked = (): boolean => !teacherFeaturesEnabled && urlHasTeacherParam();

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
const LAST_OPEN_KEY = '@ellie_pack_open_day_v1';

// Tells the teacher "Ellie was opened today on a device", at most once per device per day.
// Only the class code is sent: no student, device id or account.
export const recordPackOpenOncePerDay = async (now = new Date()): Promise<void> => {
  try {
    const code = await getActivePackCode();
    if (!code || !supabaseUrl || !supabaseAnonKey) return;
    const marker = `${code}:${now.toISOString().slice(0, 10)}`;
    if ((await AsyncStorage.getItem(LAST_OPEN_KEY)) === marker) return;

    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/record_pack_open`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_code: code }),
    });
    if (response.ok) await AsyncStorage.setItem(LAST_OPEN_KEY, marker);
  } catch {}
};

const LAST_ORIGINAL_OPEN_KEY = '@ellie_original_open_day_v1';

// The same for the original Ellie (no teacher code): "opened today on a device", at most once per
// device per day. Nothing is sent but whether the device is signed in to an account (yes or no, never
// which one), so the owner's Studio can show a count split into "with" and "without" an account.
export const recordOriginalOpenOncePerDay = async (now = new Date()): Promise<void> => {
  try {
    if ((await getActivePackCode()) || !supabaseUrl || !supabaseAnonKey) return;
    const day = now.toISOString().slice(0, 10);
    if ((await AsyncStorage.getItem(LAST_ORIGINAL_OPEN_KEY)) === day) return;
    const hasAccount = !!(await getSignedInAccountIdIfSignedIn());

    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/record_original_open`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_account: hasAccount }),
    });
    if (response.ok) await AsyncStorage.setItem(LAST_ORIGINAL_OPEN_KEY, day);
  } catch {}
};

const applyEntryCode = async (): Promise<void> => {
  // Teacher features off: a ?teacher= link does nothing.
  if (!teacherFeaturesEnabled) return;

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

export const applyEntryTeacherCode = async (): Promise<void> => {
  try {
    await applyEntryCode();
  } finally {
    // Not awaited: counting must never slow the launch down.
    void recordPackOpenOncePerDay();
    void recordOriginalOpenOncePerDay();
  }
};
