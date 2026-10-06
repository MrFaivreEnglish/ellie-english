import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PackDraft } from './teacherPackLogic';

// ---- Check before publishing -------------------------------------------------------------

// Friendly nudges, not blockers: the teacher can still publish. The screen words them.
export type PreflightWarning =
  | { kind: 'noName' }
  | { kind: 'empty' }
  | { kind: 'noPicture'; titles: string[] }
  | { kind: 'broken'; titles: string[] };

export const preflightWarnings = (draft: PackDraft): PreflightWarning[] => {
  const warnings: PreflightWarning[] = [];

  if (!draft.name.trim()) warnings.push({ kind: 'noName' });

  if (draft.libraryIds.length + draft.lessons.length + draft.chapters.length === 0) {
    warnings.push({ kind: 'empty' });
  }

  const noPicture = draft.lessons.filter((lesson) => !lesson.thumbnailUrl).map((lesson) => lesson.title);
  if (noPicture.length) warnings.push({ kind: 'noPicture', titles: noPicture });

  // A chapter that opens a lesson the Ellie no longer has would lead nowhere.
  const available = new Set([...draft.libraryIds, ...draft.lessons.map((lesson) => lesson.id)]);
  const broken = draft.chapters
    .filter((chapter) =>
      (chapter.appLinks ?? []).some((link) => link.target === 'vocabulary' && !!link.lessonId && !available.has(link.lessonId))
    )
    .map((chapter) => chapter.title);
  if (broken.length) warnings.push({ kind: 'broken', titles: broken });

  return warnings;
};

// ---- Draft autosave ----------------------------------------------------------------------
// A crashed tab or closed laptop must not lose a teacher's work. Only unpublished changes
// are kept, tied to the version they were made on.

const DRAFT_KEY_PREFIX = '@ellie_studio_draft_v1:';

export type DraftSnapshot = { baseVersion: number; savedAt: string; draft: PackDraft };

export const saveDraftSnapshot = async (code: string, baseVersion: number, draft: PackDraft) => {
  try {
    const snapshot: DraftSnapshot = { baseVersion, savedAt: new Date().toISOString(), draft };
    await AsyncStorage.setItem(DRAFT_KEY_PREFIX + code, JSON.stringify(snapshot));
  } catch {}
};

export const loadDraftSnapshot = async (code: string): Promise<DraftSnapshot | null> => {
  try {
    const raw = await AsyncStorage.getItem(DRAFT_KEY_PREFIX + code);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.baseVersion !== 'number' || !parsed.draft) return null;
    return parsed as DraftSnapshot;
  } catch {
    return null;
  }
};

export const clearDraftSnapshot = async (code: string) => {
  try {
    await AsyncStorage.removeItem(DRAFT_KEY_PREFIX + code);
  } catch {}
};
