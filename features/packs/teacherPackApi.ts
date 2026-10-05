import { supabaseAnonKey, supabaseUrl } from '../../lib/config';
import { getSignedInAccountAccessToken } from '../account/accountStorage';
import type { PackDraft, TeacherChapter, TeacherLesson } from './teacherPackLogic';

export type TeacherPack = PackDraft & {
  code: string;
  version: number;
  publishedAt: string;
};

const ENDPOINT = () => `${supabaseUrl}/functions/v1/class-packs`;

const getToken = async () => {
  if (!supabaseUrl || !supabaseAnonKey) throw new Error('Supabase is not configured on this build.');
  const token = await getSignedInAccountAccessToken();
  if (!token) throw new Error('Sign in with your teacher account first.');
  return token;
};

const headers = (token: string) => ({
  apikey: supabaseAnonKey,
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
});

const readJson = async (response: Response) => {
  const payload = await response.json().catch(() => null) as Record<string, any> | null;
  if (!response.ok || !payload) {
    throw new Error(payload?.error || `Request failed (${response.status}).`);
  }
  return payload;
};

const toTeacherPack = (raw: any): TeacherPack => ({
  code: String(raw?.code ?? ''),
  name: String(raw?.name ?? ''),
  version: Number(raw?.version ?? 1),
  publishedAt: typeof raw?.publishedAt === 'string' ? raw.publishedAt : '',
  libraryIds: Array.isArray(raw?.payload?.libraryVocabIds)
    ? raw.payload.libraryVocabIds.filter((id: unknown): id is string => typeof id === 'string')
    : [],
  lessons: Array.isArray(raw?.payload?.customVocabularyLessons)
    ? raw.payload.customVocabularyLessons.map((lesson: any): TeacherLesson => ({
        id: String(lesson.id),
        title: String(lesson.title ?? ''),
        category: typeof lesson.category === 'string' ? lesson.category : 'Class lessons',
        flashcards: Array.isArray(lesson.flashcards) ? lesson.flashcards : [],
        thumbnailUrl: typeof lesson.thumbnailUrl === 'string' ? lesson.thumbnailUrl : '',
        imageUrl: typeof lesson.imageUrl === 'string' ? lesson.imageUrl : '',
        createdAt: typeof lesson.createdAt === 'string' ? lesson.createdAt : undefined,
      }))
    : [],
  chapters: Array.isArray(raw?.payload?.customChapters)
    ? raw.payload.customChapters.map((chapter: any): TeacherChapter => ({
        id: String(chapter.id),
        categoryTitle: String(chapter.categoryTitle ?? ''),
        title: String(chapter.title ?? ''),
        url: String(chapter.url ?? ''),
        ...(chapter.appLink?.lessonId
          ? { appLink: { target: 'vocabulary' as const, lessonTitle: String(chapter.appLink.lessonTitle ?? ''), lessonId: String(chapter.appLink.lessonId) } }
          : {}),
        createdAt: typeof chapter.createdAt === 'string' ? chapter.createdAt : undefined,
      }))
    : [],
  welcome: typeof raw?.payload?.settings?.welcome === 'string' ? raw.payload.settings.welcome : '',
  hiddenGrammarTopics: Array.isArray(raw?.payload?.settings?.hiddenGrammarTopics)
    ? raw.payload.settings.hiddenGrammarTopics.filter((topic: unknown): topic is string => typeof topic === 'string')
    : [],
});

export const fetchTeacherSpace = async (): Promise<{ isTeacher: boolean; packs: TeacherPack[] }> => {
  const token = await getToken();
  const payload = await readJson(await fetch(ENDPOINT(), { method: 'GET', headers: headers(token) }));
  return {
    isTeacher: payload.isTeacher === true,
    packs: Array.isArray(payload.packs) ? payload.packs.map(toTeacherPack) : [],
  };
};

// Free sign-up while testing: the account accepts the rules and becomes a teacher.
export const registerAsTeacher = async (): Promise<void> => {
  const token = await getToken();
  await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ action: 'register', acceptTerms: true }),
  }));
};

export const createTeacherPack = async (name: string): Promise<TeacherPack> => {
  const token = await getToken();
  return toTeacherPack(await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ action: 'create', name }),
  })));
};

export const publishTeacherPack = async (
  pack: PackDraft & { code: string }
): Promise<{ version: number; publishedAt: string }> => {
  const token = await getToken();
  const payload = await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({
      action: 'publish',
      code: pack.code,
      name: pack.name,
      welcome: pack.welcome,
      hiddenGrammarTopics: pack.hiddenGrammarTopics,
      customChapters: pack.chapters,
      libraryVocabIds: pack.libraryIds,
      customVocabularyLessons: pack.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        category: lesson.category,
        flashcards: lesson.flashcards,
        thumbnailUrl: lesson.thumbnailUrl ?? '',
        imageUrl: lesson.imageUrl ?? '',
        createdAt: lesson.createdAt,
      })),
    }),
  }));
  return { version: Number(payload.version), publishedAt: String(payload.publishedAt ?? '') };
};
