import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabaseAnonKey, supabaseUrl, teacherFeaturesEnabled } from '../../lib/config';
import { fetchWithTimeout } from '../shared/fetchWithTimeout';
import { parseChapterEdits, parseLessonEdits, type BuiltInEdits, type ChapterEdit } from './builtInEditsSchema';

const LIVE_CONTENT_CACHE_KEY = 'LIVE_ADMIN_CONTENT_CACHE_V1';
const ACTIVE_PACK_CODE_KEY = '@ellie_active_pack_code_v1';
export const ACTIVE_PACK_NAME_KEY = '@ellie_active_pack_name_v1';

export type LiveContentPayload = {
  chapterLinkOverrides: any[];
  customChapters: any[];
  customVocabularyLessons: any[];
  // Grammar lessons written in Studio's Original Ellie mode. Never part of a teacher's class.
  customGrammarLessons: any[];
  // Edits to what is built into the app (hide, rename, fix a word, re-link a chapter), made in Studio.
  chapterEdits: Record<string, ChapterEdit>;
  lessonEdits: Pick<BuiltInEdits, 'vocabulary' | 'grammar'>;
  // Ids of bundled vocabulary lessons a class pack picked from the shared library.
  // null means no pack filter: every bundled lesson is shown (the default Ellie).
  libraryVocabIds: string[] | null;
  settings: PackSettings;
};

// Teacher choices that shape what a joined class sees. Defaults mean "nothing changed".
export type PackSettings = {
  welcome: string;
  // Titles of grammar subcategories (for example "Temps du présent") the teacher switched off.
  hiddenGrammarTopics: string[];
  // Ids of single grammar lessons the teacher switched off inside the topics that stay on.
  hiddenGrammarLessons: string[];
};

export const defaultPackSettings = (): PackSettings => ({ welcome: '', hiddenGrammarTopics: [], hiddenGrammarLessons: [] });

const normalizeSettings = (value: any): PackSettings => ({
  welcome: typeof value?.welcome === 'string' ? value.welcome.slice(0, 300) : '',
  hiddenGrammarTopics: Array.isArray(value?.hiddenGrammarTopics)
    ? value.hiddenGrammarTopics.filter((topic: unknown): topic is string => typeof topic === 'string')
    : [],
  hiddenGrammarLessons: Array.isArray(value?.hiddenGrammarLessons)
    ? value.hiddenGrammarLessons.filter((id: unknown): id is string => typeof id === 'string')
    : [],
});

export type LiveContentSnapshot = {
  version: number;
  publishedAt: string;
  payload: LiveContentPayload;
};

const emptyPayload = (): LiveContentPayload => ({
  chapterLinkOverrides: [],
  customChapters: [],
  customVocabularyLessons: [],
  customGrammarLessons: [],
  chapterEdits: {},
  lessonEdits: { vocabulary: {}, grammar: {} },
  libraryVocabIds: null,
  settings: defaultPackSettings(),
});

const normalizePayload = (value: any): LiveContentPayload => ({
  chapterLinkOverrides: Array.isArray(value?.chapterLinkOverrides) ? value.chapterLinkOverrides : [],
  customChapters: Array.isArray(value?.customChapters) ? value.customChapters : [],
  customVocabularyLessons: Array.isArray(value?.customVocabularyLessons) ? value.customVocabularyLessons : [],
  customGrammarLessons: Array.isArray(value?.customGrammarLessons) ? value.customGrammarLessons : [],
  chapterEdits: parseChapterEdits(value?.chapterEdits),
  lessonEdits: parseLessonEdits(value?.lessonEdits),
  libraryVocabIds: Array.isArray(value?.libraryVocabIds)
    ? value.libraryVocabIds.filter((id: unknown): id is string => typeof id === 'string')
    : null,
  settings: normalizeSettings(value?.settings),
});

const normalizeSnapshot = (value: any): LiveContentSnapshot | null => {
  const version = Number(value?.version);
  if (!Number.isFinite(version) || version < 1 || !value?.payload) return null;

  return {
    version: Math.floor(version),
    publishedAt: typeof value.published_at === 'string'
      ? value.published_at
      : typeof value.publishedAt === 'string'
        ? value.publishedAt
        : '',
    payload: normalizePayload(value.payload),
  };
};

let memorySnapshot: LiveContentSnapshot | null = null;
let fetchInFlight: Promise<LiveContentSnapshot | null> | null = null;
// Screens ask for a refresh each time they get focus and each time the app comes back to the foreground,
// but the content only changes on a publish. Supabase is asked at most once per window; restarting the
// app, joining or leaving a class asks again straight away.
const REFRESH_WINDOW_MS = 10 * 60 * 1000;
let lastFetchAt = 0;
// undefined = not read from storage yet; null = no class joined (default Ellie).
let activePackCode: string | null | undefined;

export const normalizePackCode = (value: string) => value.trim().toUpperCase();

export const getActivePackCode = async (): Promise<string | null> => {
  // Teacher features off: a code left over from a test is ignored, so the app stays the original Ellie.
  if (!teacherFeaturesEnabled) return null;
  if (activePackCode !== undefined) return activePackCode;
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_PACK_CODE_KEY);
    activePackCode = raw ? normalizePackCode(raw) || null : null;
  } catch {
    activePackCode = null;
  }
  return activePackCode;
};

// Switching class drops the in-memory snapshot so the next read fetches the right content.
export const setActivePackCode = async (code: string | null) => {
  activePackCode = code ? normalizePackCode(code) || null : null;
  memorySnapshot = null;
  fetchInFlight = null;
  lastFetchAt = 0;
  try {
    if (activePackCode) await AsyncStorage.setItem(ACTIVE_PACK_CODE_KEY, activePackCode);
    else await AsyncStorage.removeItem(ACTIVE_PACK_CODE_KEY);
  } catch {}
};

const cacheKeyFor = (packCode: string | null) =>
  packCode ? `${LIVE_CONTENT_CACHE_KEY}:PACK:${packCode}` : LIVE_CONTENT_CACHE_KEY;

const readCachedSnapshot = async (packCode: string | null) => {
  try {
    const raw = await AsyncStorage.getItem(cacheKeyFor(packCode));
    return raw ? normalizeSnapshot(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
};

const cacheSnapshot = async (snapshot: LiveContentSnapshot, packCode: string | null) => {
  memorySnapshot = snapshot;
  try {
    await AsyncStorage.setItem(cacheKeyFor(packCode), JSON.stringify(snapshot));
  } catch {}
};

// Long enough for the lessons on slow wifi; after that the copy on the phone is used.
const fetchContent = fetchWithTimeout(12_000);

const postClassPack = (body: Record<string, unknown>) =>
  fetchContent(`${supabaseUrl}/rest/v1/rpc/get_class_pack`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

// A class pack is fetched by join code through get_class_pack, so codes cannot be listed. With the copy the
// phone already has (known), the server answers without the lessons when they did not change, and that copy
// is given back (20261213120000_lighter_requests.sql).
export const fetchPackByCode = async (
  code: string,
  known: LiveContentSnapshot | null = null
): Promise<(LiveContentSnapshot & { name: string }) | null> => {
  if (!supabaseUrl || !supabaseAnonKey) throw new Error('Supabase is not configured on this build.');

  const p_code = normalizePackCode(code);
  let response = await postClassPack(known ? { p_code, p_known_version: known.version } : { p_code });
  // A server without that migration does not know p_known_version: ask the old way.
  if (known && response.status === 404) response = await postClassPack({ p_code });
  if (!response.ok) throw new Error(`Class lookup failed (${response.status})`);

  const row = await response.json();
  const name = typeof row?.name === 'string' ? row.name : '';
  if (known && row?.unchanged === true && Number(row?.version) === known.version) return { ...known, name };
  const snapshot = normalizeSnapshot(row);
  if (!snapshot) return null;
  return { ...snapshot, name };
};

// The phone sends the version it has, so an unchanged answer is a few bytes rather than every lesson.
const fetchRemoteSnapshot = async (packCode: string | null): Promise<LiveContentSnapshot | null> => {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  const known = await readCachedSnapshot(packCode);
  if (packCode) {
    const pack = await fetchPackByCode(packCode, known);
    // Keep the teacher's name current: if they rename themselves, students see it on the next refresh.
    if (pack) AsyncStorage.setItem(ACTIVE_PACK_NAME_KEY, pack.name).catch(() => {});
    return pack;
  }

  // Only a row with another version comes back: none means the copy on the phone is current.
  const changedOnly = known ? `&version=neq.${known.version}` : '';
  const response = await fetchContent(
    `${supabaseUrl}/rest/v1/published_admin_content?id=eq.live${changedOnly}&select=version,payload,published_at`,
    {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
      },
    }
  );

  if (!response.ok) throw new Error(`Live content fetch failed (${response.status})`);

  const rows = await response.json() as any[];
  if (known && (!Array.isArray(rows) || rows.length === 0)) return known;
  return normalizeSnapshot(rows[0]);
};

export const getLiveContentSnapshot = async (
  options: { forceRefresh?: boolean } = {}
): Promise<LiveContentSnapshot | null> => {
  const packCode = await getActivePackCode();
  if (!options.forceRefresh && memorySnapshot) return memorySnapshot;
  // Also covers "nothing published": the empty answer is kept for the window like any other.
  if (lastFetchAt > 0 && Date.now() - lastFetchAt < REFRESH_WINDOW_MS) return memorySnapshot;
  if (fetchInFlight) return fetchInFlight;

  fetchInFlight = (async () => {
    try {
      const remote = await fetchRemoteSnapshot(packCode);
      if (remote) await cacheSnapshot(remote, packCode);
      // An answer for a class that was left meanwhile must not hold back the new class's first fetch.
      if (packCode === (await getActivePackCode())) {
        if (!remote) memorySnapshot = null;
        lastFetchAt = Date.now();
      }
      return remote;
    } catch {
      if (memorySnapshot) return memorySnapshot;
      const cached = await readCachedSnapshot(packCode);
      if (cached) memorySnapshot = cached;
      return cached;
    } finally {
      fetchInFlight = null;
    }
  })();

  return fetchInFlight;
};

export const setLiveContentSnapshotCache = async (snapshot: LiveContentSnapshot) => {
  const packCode = await getActivePackCode();
  // Publishing goes to the default live content, so it must not overwrite a joined class's cache.
  if (packCode) return;
  await cacheSnapshot({
    ...snapshot,
    payload: normalizePayload(snapshot.payload ?? emptyPayload()),
  }, null);
};
