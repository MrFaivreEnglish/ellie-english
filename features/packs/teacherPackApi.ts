import { supabaseAnonKey, supabaseUrl } from '../../lib/config';
import { getSignedInAccountAccessToken } from '../account/accountStorage';
import type { NameRule, NameRuleKind } from '../account/nameFilter';
import { normalizeCustomGrammarLesson, type CustomGrammarLesson } from '../grammar/customGrammar';
import { parseChapterEdits, parseLessonEdits, type BuiltInEdits } from '../lessons/builtInEditsSchema';
import type { PackDraft, TeacherChapter, TeacherLesson } from './teacherPackLogic';

// How many times Ellie was opened on a day (one count per device per day). Nobody is identified.
// accounts (original Ellie only): how many of those openings were from a device signed in to an account.
export type DailyOpens = { day: string; opens: number; accounts?: number };

export type TeacherSpace = {
  isTeacher: boolean;
  isAdmin: boolean;
  suspended: boolean;
  packs: TeacherPack[];
  stats: DailyOpens[];
};

export type AdminTeacher = {
  userId: string;
  username: string;
  suspended: boolean;
  createdAt: string;
  isYou: boolean;
  opens7d: number;
  stats: DailyOpens[];
  pack: {
    code: string;
    name: string;
    version: number;
    publishedAt: string;
    libraryCount: number;
    lessonCount: number;
    chapterCount: number;
  } | null;
};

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

const parseLesson = (lesson: any): TeacherLesson => ({
  id: String(lesson.id),
  title: String(lesson.title ?? ''),
  category: typeof lesson.category === 'string' ? lesson.category : 'Class lessons',
  flashcards: Array.isArray(lesson.flashcards) ? lesson.flashcards : [],
  description: typeof lesson.description === 'string' ? lesson.description : '',
  thumbnailUrl: typeof lesson.thumbnailUrl === 'string' ? lesson.thumbnailUrl : '',
  imageUrl: typeof lesson.imageUrl === 'string' ? lesson.imageUrl : '',
  ...([1, 2, 3].includes(Number(lesson.difficulty)) ? { difficulty: Number(lesson.difficulty) } : {}),
  createdAt: typeof lesson.createdAt === 'string' ? lesson.createdAt : undefined,
});

const parseLink = (link: any) =>
  (link?.target === 'vocabulary' || link?.target === 'grammar') && (link.lessonId || link.lessonTitle)
    ? {
        target: link.target as 'vocabulary' | 'grammar',
        lessonTitle: String(link.lessonTitle ?? ''),
        ...(link.lessonId ? { lessonId: String(link.lessonId) } : {}),
      }
    : null;

const parseChapter = (chapter: any): TeacherChapter => {
  // Content from before chapters had several links has one: it becomes a list of one.
  const parsed = Array.isArray(chapter?.appLinks) ? chapter.appLinks.map(parseLink).filter(Boolean) : [];
  const single = parseLink(chapter?.appLink);
  const appLinks = parsed.length ? parsed : single ? [single] : [];
  return {
    id: String(chapter.id),
    categoryTitle: String(chapter.categoryTitle ?? ''),
    title: String(chapter.title ?? ''),
    url: String(chapter.url ?? ''),
    ...(typeof chapter.categoryIcon === 'string' && chapter.categoryIcon ? { categoryIcon: chapter.categoryIcon } : {}),
    ...(typeof chapter.categoryColor === 'string' && chapter.categoryColor ? { categoryColor: chapter.categoryColor } : {}),
    ...(Number(chapter.position) > 0 ? { position: Number(chapter.position) } : {}),
    ...(appLinks.length ? { appLinks } : {}),
    createdAt: typeof chapter.createdAt === 'string' ? chapter.createdAt : undefined,
  };
};

const serializeLesson = (lesson: TeacherLesson) => ({
  id: lesson.id,
  title: lesson.title,
  category: lesson.category,
  description: lesson.description ?? '',
  flashcards: lesson.flashcards,
  thumbnailUrl: lesson.thumbnailUrl ?? '',
  imageUrl: lesson.imageUrl ?? '',
  difficulty: lesson.difficulty ?? 0,
  createdAt: lesson.createdAt,
});

const toTeacherPack = (raw: any): TeacherPack => ({
  code: String(raw?.code ?? ''),
  name: String(raw?.name ?? ''),
  version: Number(raw?.version ?? 1),
  publishedAt: typeof raw?.publishedAt === 'string' ? raw.publishedAt : '',
  libraryIds: Array.isArray(raw?.payload?.libraryVocabIds)
    ? raw.payload.libraryVocabIds.filter((id: unknown): id is string => typeof id === 'string')
    : [],
  lessons: Array.isArray(raw?.payload?.customVocabularyLessons) ? raw.payload.customVocabularyLessons.map(parseLesson) : [],
  chapters: Array.isArray(raw?.payload?.customChapters) ? raw.payload.customChapters.map(parseChapter) : [],
  welcome: typeof raw?.payload?.settings?.welcome === 'string' ? raw.payload.settings.welcome : '',
  // Packs published before the credit option existed show the teacher's name, as the new default does.
  showCredit: raw?.payload?.settings?.showCredit !== false,
  creditName: typeof raw?.payload?.settings?.creditName === 'string' ? raw.payload.settings.creditName : '',
  hiddenGrammarTopics: Array.isArray(raw?.payload?.settings?.hiddenGrammarTopics)
    ? raw.payload.settings.hiddenGrammarTopics.filter((topic: unknown): topic is string => typeof topic === 'string')
    : [],
  hiddenGrammarLessons: Array.isArray(raw?.payload?.settings?.hiddenGrammarLessons)
    ? raw.payload.settings.hiddenGrammarLessons.filter((id: unknown): id is string => typeof id === 'string')
    : [],
});

export const fetchTeacherSpace = async (): Promise<TeacherSpace> => {
  const token = await getToken();
  const payload = await readJson(await fetch(ENDPOINT(), { method: 'GET', headers: headers(token) }));
  return {
    isTeacher: payload.isTeacher === true,
    isAdmin: payload.isAdmin === true,
    suspended: payload.suspended === true,
    packs: Array.isArray(payload.packs) ? payload.packs.map(toTeacherPack) : [],
    stats: Array.isArray(payload.stats)
      ? payload.stats
          .filter((row: any) => typeof row?.day === 'string')
          .map((row: any): DailyOpens => ({ day: row.day, opens: Number(row.opens) || 0 }))
      : [],
  };
};

export const fetchAdminTeachers = async (): Promise<AdminTeacher[]> => {
  const token = await getToken();
  const payload = await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ action: 'admin-list' }),
  }));
  return Array.isArray(payload.teachers)
    ? payload.teachers.map((teacher: any): AdminTeacher => ({
        ...teacher,
        stats: Array.isArray(teacher.stats)
          ? teacher.stats
              .filter((row: any) => typeof row?.day === 'string')
              .map((row: any): DailyOpens => ({ day: row.day, opens: Number(row.opens) || 0 }))
          : [],
      }))
    : [];
};

// totalXp: everything the student has earned, which gives their level; null from a server that does not send it yet.
// blockedName: the saved username or name breaks the name filter (the students' board shows it as dots).
export type AdminStudentRow = {
  id: string;
  place: number;
  name: string;
  username: string;
  xp: number;
  totalXp: number | null;
  hidden: boolean;
  blockedName: boolean;
};

// Every student with an account, hidden ones and those with no XP included (owner only).
export const fetchAdminLeaderboard = async (scope: 'week' | 'year' | 'all'): Promise<AdminStudentRow[]> => {
  const token = await getToken();
  const payload = await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ action: 'admin-leaderboard', scope }),
  }));
  return Array.isArray(payload.students)
    ? payload.students.map((student: any, index: number): AdminStudentRow => ({
        id: typeof student?.id === 'string' ? student.id : '',
        place: Number(student?.place) || index + 1,
        name: typeof student?.name === 'string' ? student.name : '?',
        username: typeof student?.username === 'string' ? student.username : '',
        xp: Math.max(0, Math.floor(Number(student?.xp) || 0)),
        totalXp: student?.totalXp == null ? null : Math.max(0, Math.floor(Number(student.totalXp) || 0)),
        hidden: student?.hidden === true,
        blockedName: student?.blockedName === true,
      }))
    : [];
};

const postAdmin = async (body: Record<string, unknown>) => {
  const token = await getToken();
  return readJson(await fetch(ENDPOINT(), { method: 'POST', headers: headers(token), body: JSON.stringify(body) }));
};

export const fetchNameRules = async (): Promise<NameRule[]> => {
  const payload = await postAdmin({ action: 'admin-name-rules' });
  return Array.isArray(payload.rules)
    ? payload.rules.filter((rule: any): rule is NameRule =>
        typeof rule?.word === 'string' && (rule.kind === 'part' || rule.kind === 'exact' || rule.kind === 'allow'))
    : [];
};

export const addNameRule = async (word: string, kind: NameRuleKind): Promise<NameRule> => {
  const payload = await postAdmin({ action: 'admin-name-rule-add', word, kind });
  return { word: String(payload.word ?? word), kind };
};

export const removeNameRule = async (word: string): Promise<void> => {
  await postAdmin({ action: 'admin-name-rule-remove', word });
};

// The rule word the name breaks, or null when the name is allowed.
export const checkStudentName = async (name: string): Promise<string | null> => {
  const payload = await postAdmin({ action: 'admin-name-check', name });
  return typeof payload.blockedBy === 'string' ? payload.blockedBy : null;
};

// XP back to 0, the weekly boards included; the student's phone takes it at its next sync.
export const resetStudentXp = async (userId: string): Promise<void> => {
  await postAdmin({ action: 'admin-reset-xp', userId });
};

export const renameStudent = async (userId: string, name: string): Promise<string> => {
  const payload = await postAdmin({ action: 'admin-rename-student', userId, name });
  return typeof payload.name === 'string' ? payload.name : name;
};

export const setTeacherSuspended =async (userId: string, suspended: boolean): Promise<void> => {
  const token = await getToken();
  await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ action: 'admin-set-suspended', userId, suspended }),
  }));
};

// Students have hidden technical emails, so a normal "forgot password" email cannot reach them:
// the owner sets a new password and tells the student.
export const resetStudentPassword = async (username: string, newPassword: string): Promise<string> => {
  const token = await getToken();
  const payload = await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ action: 'admin-reset-password', username, newPassword }),
  }));
  return typeof payload.username === 'string' ? payload.username : username;
};

export const deleteTeacher = async (userId: string): Promise<void> => {
  const token = await getToken();
  await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ action: 'admin-delete-teacher', userId }),
  }));
};

// The account gives the teacher code from the owner, accepts the rules and becomes a teacher.
export const registerAsTeacher = async (signupCode: string): Promise<void> => {
  const token = await getToken();
  await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ action: 'register', acceptTerms: true, signupCode: signupCode.trim() }),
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
      showCredit: pack.showCredit,
      creditName: pack.creditName,
      hiddenGrammarTopics: pack.hiddenGrammarTopics,
      hiddenGrammarLessons: pack.hiddenGrammarLessons,
      customChapters: pack.chapters,
      libraryVocabIds: pack.libraryIds,
      customVocabularyLessons: pack.lessons.map(serializeLesson),
    }),
  }));
  return { version: Number(payload.version), publishedAt: String(payload.publishedAt ?? '') };
};

// ---- The original Ellie (owner only) -------------------------------------------------------

// The lessons and chapters added on top of the lessons built into the app. version 0 = nothing
// has been published yet.
export type LiveContent = {
  version: number;
  publishedAt: string;
  lessons: TeacherLesson[];
  chapters: TeacherChapter[];
  grammarLessons: CustomGrammarLesson[];
  edits: BuiltInEdits;
  // Openings of the original Ellie, last days, oldest first.
  stats: DailyOpens[];
};

export const fetchLiveContent = async (): Promise<LiveContent> => {
  const token = await getToken();
  const payload = await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ action: 'admin-live-get' }),
  }));
  return {
    version: Number(payload.version) || 0,
    publishedAt: typeof payload.publishedAt === 'string' ? payload.publishedAt : '',
    lessons: Array.isArray(payload.customVocabularyLessons) ? payload.customVocabularyLessons.map(parseLesson) : [],
    chapters: Array.isArray(payload.customChapters) ? payload.customChapters.map(parseChapter) : [],
    grammarLessons: Array.isArray(payload.customGrammarLessons)
      ? payload.customGrammarLessons
          .map(normalizeCustomGrammarLesson)
          .filter((lesson: CustomGrammarLesson | null): lesson is CustomGrammarLesson => !!lesson)
      : [],
    edits: {
      chapters: parseChapterEdits(payload.chapterEdits),
      ...parseLessonEdits(payload.lessonEdits),
    },
    stats: Array.isArray(payload.stats)
      ? payload.stats.map((row: any): DailyOpens => {
          const opens = Number(row.opens) || 0;
          const day: DailyOpens = { day: String(row.day), opens };
          if (row.accounts !== undefined) day.accounts = Math.min(opens, Number(row.accounts) || 0);
          return day;
        })
      : [],
  };
};

// Every day on record for the original Ellie, newest first (owner only).
export const fetchOriginalHistory = async (): Promise<DailyOpens[]> => {
  const token = await getToken();
  const payload = await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ action: 'admin-original-history' }),
  })).catch((error: unknown) => {
    // A server deployed before this action existed answers "Unknown teacher." (older) or "Unknown action.".
    if (error instanceof Error && /^Unknown (teacher|action)\.$/.test(error.message)) {
      throw new Error('The Ellie server is out of date and cannot show the history yet. Redeploy the class-packs function in Supabase, then try again.');
    }
    throw error;
  });
  return Array.isArray(payload.days)
    ? payload.days
        .filter((row: any) => typeof row?.day === 'string')
        .map((row: any): DailyOpens => {
          const opens = Number(row.opens) || 0;
          const day: DailyOpens = { day: row.day, opens };
          if (row.accounts !== undefined) day.accounts = Math.min(opens, Number(row.accounts) || 0);
          return day;
        })
    : [];
};

export const publishLiveContent = async (
  content: {
    baseVersion: number;
    lessons: TeacherLesson[];
    chapters: TeacherChapter[];
    grammarLessons?: CustomGrammarLesson[];
    edits?: BuiltInEdits;
  }
): Promise<{ version: number; publishedAt: string }> => {
  const token = await getToken();
  const payload = await readJson(await fetch(ENDPOINT(), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({
      action: 'admin-live-publish',
      baseVersion: content.baseVersion,
      customVocabularyLessons: content.lessons.map(serializeLesson),
      customChapters: content.chapters,
      ...(content.grammarLessons ? { customGrammarLessons: content.grammarLessons } : {}),
      ...(content.edits ? { chapterEdits: content.edits.chapters, lessonEdits: { vocabulary: content.edits.vocabulary, grammar: content.edits.grammar } } : {}),
    }),
  }));
  return { version: Number(payload.version), publishedAt: String(payload.publishedAt ?? '') };
};
