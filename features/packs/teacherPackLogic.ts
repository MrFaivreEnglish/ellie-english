import type { Word } from '../../types/VocabularyTypes';

export type TeacherLesson = {
  id: string;
  title: string;
  category: string;
  flashcards: Word[];
  // Both optional: a lesson works with words alone.
  thumbnailUrl?: string;
  imageUrl?: string;
  createdAt?: string;
};

export type TeacherChapter = {
  id: string;
  categoryTitle: string;
  title: string;
  url: string;
  // Optional vocabulary lesson (library or the teacher's own) opened from the chapter.
  appLink?: { target: 'vocabulary'; lessonTitle: string; lessonId: string };
  // Place within its level (1, 2, 3...), so students see chapters in the teacher's order.
  position?: number;
  createdAt?: string;
};

// Everything a teacher edits for one class; "dirty" means the draft differs from what was published.
export type PackDraft = {
  name: string;
  welcome: string;
  libraryIds: string[];
  lessons: TeacherLesson[];
  chapters: TeacherChapter[];
  hiddenGrammarTopics: string[];
};

// One word per line; the translation follows a tab (spreadsheet paste), a semicolon or a comma.
// Only the first separator splits the line, so a translation may itself contain commas
// ("peas<tab>pois, petits pois"). A tab wins over a semicolon, a semicolon over a comma.
export const parseWordList = (text: string): Word[] =>
  text
    .split(/\r?\n/)
    .map((line) => {
      const separator = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
      const at = line.indexOf(separator);
      if (at < 0) return null;
      return { english: line.slice(0, at).trim(), french: line.slice(at + 1).trim() };
    })
    .filter((word): word is Word => !!word && !!word.english && !!word.french);

// The reverse, for editing a lesson: tab-separated so nothing in a word is ever misread.
export const wordsToText = (words: Word[]): string => words.map((word) => `${word.english}\t${word.french}`).join('\n');

// Library lessons hold either a flat word list or groups of words (categories).
export const countLessonWords = (lesson: { flashcards?: any[] } | null | undefined): number => {
  const cards = lesson?.flashcards;
  if (!Array.isArray(cards) || cards.length === 0) return 0;
  if (Array.isArray(cards[0]?.words)) {
    return cards.reduce((total, group) => total + (Array.isArray(group?.words) ? group.words.length : 0), 0);
  }
  return cards.length;
};

export const makeTeacherLessonId = (now = Date.now()) => `pack-${now}`;
export const makeTeacherChapterId = (now = Date.now()) => `chapter-${now}`;

// The link a teacher sends to students: Ellie's web address plus their code.
export const makeTeacherLink = (baseUrl: string, code: string) =>
  `${baseUrl.replace(/[?#].*$/, '').replace(/\/*$/, '/')}?teacher=${encodeURIComponent(code)}`;

export const isWebUrl = (value: string) => /^https?:\/\/\S+$/i.test(value.trim());

export const toggleLibraryId = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((existing) => existing !== id) : [...ids, id];

// "Select all" on a category: clears it if every lesson is already picked, else picks the rest.
export const toggleLibraryCategory = (ids: string[], categoryLessonIds: string[]): string[] => {
  const allPicked = categoryLessonIds.every((id) => ids.includes(id));
  if (allPicked) return ids.filter((id) => !categoryLessonIds.includes(id));
  return [...ids, ...categoryLessonIds.filter((id) => !ids.includes(id))];
};

// Moves one item up (-1) or down (+1); a move past either end changes nothing.
export const moveItem = <T,>(items: T[], index: number, delta: -1 | 1): T[] => {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

// Moves a chapter among the chapters of the same level only, then renumbers every level.
export const moveChapter = (chapters: TeacherChapter[], chapterId: string, delta: -1 | 1): TeacherChapter[] => {
  const index = chapters.findIndex((chapter) => chapter.id === chapterId);
  if (index < 0) return chapters;
  const level = chapters[index].categoryTitle;
  let target = index + delta;
  while (target >= 0 && target < chapters.length && chapters[target].categoryTitle !== level) target += delta;
  if (target < 0 || target >= chapters.length) return chapters;
  const next = [...chapters];
  [next[index], next[target]] = [next[target], next[index]];
  return renumberChapters(next);
};

// position = 1, 2, 3... inside each level, following the order of the list.
export const renumberChapters = (chapters: TeacherChapter[]): TeacherChapter[] => {
  const counters = new Map<string, number>();
  return chapters.map((chapter) => {
    const position = (counters.get(chapter.categoryTitle) ?? 0) + 1;
    counters.set(chapter.categoryTitle, position);
    return chapter.position === position ? chapter : { ...chapter, position };
  });
};

export const renameLevel = (chapters: TeacherChapter[], from: string, to: string): TeacherChapter[] =>
  renumberChapters(chapters.map((chapter) => (chapter.categoryTitle === from ? { ...chapter, categoryTitle: to } : chapter)));

// A copy placed right after the original, with its own id so editing one leaves the other alone.
export const duplicateLesson = (
  lessons: TeacherLesson[],
  lessonId: string,
  copySuffix = '(copy)',
  now = Date.now()
): TeacherLesson[] => {
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  if (index < 0) return lessons;
  const original = lessons[index];
  const copy: TeacherLesson = {
    ...original,
    id: makeTeacherLessonId(now),
    title: `${original.title} ${copySuffix}`.slice(0, 120),
    flashcards: original.flashcards.map((word) => ({ ...word })),
    createdAt: new Date(now).toISOString(),
  };
  return [...lessons.slice(0, index + 1), copy, ...lessons.slice(index + 1)];
};

// A library lesson's words, grouped the way the lesson shows them (flat lessons have one group).
export const lessonWordGroups = (lesson: { flashcards?: any[] } | null | undefined): Array<{ category?: string; words: Word[] }> => {
  const cards = lesson?.flashcards;
  if (!Array.isArray(cards) || cards.length === 0) return [];
  if (Array.isArray(cards[0]?.words)) {
    return cards.map((group) => ({ category: group.category, words: Array.isArray(group.words) ? group.words : [] }));
  }
  return [{ words: cards }];
};

const sorted = (values: string[]) => [...values].sort();

export const sameContent = (a: PackDraft, b: PackDraft) =>
  a.name === b.name &&
  a.welcome === b.welcome &&
  JSON.stringify(sorted(a.libraryIds)) === JSON.stringify(sorted(b.libraryIds)) &&
  JSON.stringify(sorted(a.hiddenGrammarTopics)) === JSON.stringify(sorted(b.hiddenGrammarTopics)) &&
  JSON.stringify(a.lessons) === JSON.stringify(b.lessons) &&
  JSON.stringify(a.chapters) === JSON.stringify(b.chapters);
