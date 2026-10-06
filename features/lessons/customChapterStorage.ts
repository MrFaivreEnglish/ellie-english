import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLiveContentSnapshot } from './liveContentStorage';
import type { ChapterAppLinkTarget } from './chapterLinkStorage';

const CUSTOM_CHAPTERS_KEY = 'CUSTOM_CHAPTERS_V1';
const DELETED_CUSTOM_CHAPTER_IDS_KEY = 'DELETED_CUSTOM_CHAPTER_IDS_V1';

export type CustomChapter = {
  id: string;
  categoryTitle: string;
  categoryIcon: string;
  categoryColor: string;
  title: string;
  url: string;
  // The single link the first version of the admin tools wrote; kept for old content.
  appLink?: ChapterAppLinkTarget;
  // Vocabulary and grammar lessons from the app to revise with the chapter (shown in the
  // Vocabulary and Grammar columns of the chapter card, like the built-in chapters).
  appLinks?: ChapterAppLinkTarget[];
  position: number;
  isCustom: true;
  createdAt: string;
  updatedAt: string;
};

const MAX_CHAPTER_APP_LINKS = 12;

const parseAppLink = (raw: any): ChapterAppLinkTarget | null => {
  const target = raw?.target === 'grammar' || raw?.target === 'vocabulary' ? raw.target : null;
  const lessonTitle = String(raw?.lessonTitle ?? '').trim();
  const lessonId = String(raw?.lessonId ?? '').trim();
  if (!target || (!lessonId && !lessonTitle)) return null;
  return { target, lessonTitle, ...(lessonId ? { lessonId } : {}) };
};

const parseAppLinks = (raw: any): ChapterAppLinkTarget[] => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const links: ChapterAppLinkTarget[] = [];
  raw.forEach((item) => {
    const link = parseAppLink(item);
    if (!link) return;
    const key = `${link.target}:${link.lessonId ?? link.lessonTitle.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    links.push(link);
  });
  return links.slice(0, MAX_CHAPTER_APP_LINKS);
};

export const normalizeCustomChapter = (value: any): CustomChapter | null => {
  if (!value || typeof value !== 'object') return null;

  const id = String(value.id ?? '').trim();
  const categoryTitle = String(value.categoryTitle ?? '').trim();
  const title = String(value.title ?? '').trim();
  const url = String(value.url ?? '').trim();
  const appLink = parseAppLink(value.appLink) ?? undefined;
  const appLinks = parseAppLinks(value.appLinks);

  if (!id || !categoryTitle || !title || (!url && !appLink && appLinks.length === 0)) return null;

  const now = new Date().toISOString();
  const position = Number(value.position);

  return {
    id,
    categoryTitle,
    categoryIcon: String(value.categoryIcon ?? '').trim() || '📚',
    categoryColor: String(value.categoryColor ?? '').trim() || '#1671B6',
    title,
    url,
    ...(appLink ? { appLink } : {}),
    ...(appLinks.length ? { appLinks } : {}),
    position: Number.isFinite(position) ? Math.max(0, Math.floor(position)) : 0,
    isCustom: true,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : now,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : now,
  };
};

const readLocalChapters = async (): Promise<CustomChapter[]> => {
  try {
    const raw = await AsyncStorage.getItem(CUSTOM_CHAPTERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.map(normalizeCustomChapter).filter((value): value is CustomChapter => !!value)
      : [];
  } catch {
    return [];
  }
};

const readDeletedIds = async () => {
  try {
    const raw = await AsyncStorage.getItem(DELETED_CUSTOM_CHAPTER_IDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set<string>(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set<string>();
  }
};

const writeDeletedIds = async (ids: Set<string>) => {
  await AsyncStorage.setItem(DELETED_CUSTOM_CHAPTER_IDS_KEY, JSON.stringify([...ids]));
};

const sortChapters = (chapters: CustomChapter[]) => [...chapters].sort((a, b) => {
  const categoryCompare = a.categoryTitle.localeCompare(b.categoryTitle, undefined, { sensitivity: 'base' });
  if (categoryCompare !== 0) return categoryCompare;
  if (a.position !== b.position) {
    if (a.position === 0) return 1;
    if (b.position === 0) return -1;
    return a.position - b.position;
  }
  return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
});

export const getCustomChapters = async (
  options: { forceRefresh?: boolean } = {}
): Promise<CustomChapter[]> => {
  const [snapshot, local, deletedIds] = await Promise.all([
    getLiveContentSnapshot(options),
    readLocalChapters(),
    readDeletedIds(),
  ]);
  const remote = (snapshot?.payload.customChapters ?? [])
    .map(normalizeCustomChapter)
    .filter((value): value is CustomChapter => !!value);
  const merged = new Map(remote.map((chapter) => [chapter.id, chapter] as const));
  local.forEach((chapter) => merged.set(chapter.id, chapter));
  deletedIds.forEach((id) => merged.delete(id));
  return sortChapters([...merged.values()]);
};

export const saveCustomChapter = async (
  chapter: Omit<CustomChapter, 'isCustom' | 'createdAt' | 'updatedAt'> & { createdAt?: string }
) => {
  const existing = await readLocalChapters();
  const now = new Date().toISOString();
  const next = normalizeCustomChapter({
    ...chapter,
    isCustom: true,
    createdAt: chapter.createdAt ?? now,
    updatedAt: now,
  });
  if (!next) throw new Error('Complete the chapter before saving it.');

  await AsyncStorage.setItem(
    CUSTOM_CHAPTERS_KEY,
    JSON.stringify([next, ...existing.filter((item) => item.id !== next.id)])
  );
  const deletedIds = await readDeletedIds();
  deletedIds.delete(next.id);
  await writeDeletedIds(deletedIds);
  return getCustomChapters();
};

export const deleteCustomChapter = async (id: string) => {
  const existing = await readLocalChapters();
  await AsyncStorage.setItem(CUSTOM_CHAPTERS_KEY, JSON.stringify(existing.filter((item) => item.id !== id)));
  const deletedIds = await readDeletedIds();
  deletedIds.add(id);
  await writeDeletedIds(deletedIds);
  return getCustomChapters();
};

export const clearCustomChapterDeletionMarkers = async () => {
  await AsyncStorage.removeItem(DELETED_CUSTOM_CHAPTER_IDS_KEY);
};

export const clearLocalCustomChapterDrafts = async () => {
  await Promise.all([
    AsyncStorage.removeItem(CUSTOM_CHAPTERS_KEY),
    AsyncStorage.removeItem(DELETED_CUSTOM_CHAPTER_IDS_KEY),
  ]);
};
