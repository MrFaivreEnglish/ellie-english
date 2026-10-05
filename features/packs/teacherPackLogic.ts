import type { Word } from '../../types/VocabularyTypes';

export type TeacherLesson = {
  id: string;
  title: string;
  category: string;
  flashcards: Word[];
  createdAt?: string;
};

// One word per line; the translation follows a tab (spreadsheet paste), a semicolon or a comma.
export const parseWordList = (text: string): Word[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.split(/\t|;|,/).map((part) => part.trim()))
    .filter((parts) => parts[0] && parts[1])
    .map((parts) => ({ english: parts[0], french: parts[1] }));

export const makeTeacherLessonId = (now = Date.now()) => `pack-${now}`;

export const toggleLibraryId = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((existing) => existing !== id) : [...ids, id];

// "Select all" on a category: clears it if every lesson is already picked, else picks the rest.
export const toggleLibraryCategory = (ids: string[], categoryLessonIds: string[]): string[] => {
  const allPicked = categoryLessonIds.every((id) => ids.includes(id));
  if (allPicked) return ids.filter((id) => !categoryLessonIds.includes(id));
  return [...ids, ...categoryLessonIds.filter((id) => !ids.includes(id))];
};

export const sameContent = (
  a: { name: string; libraryIds: string[]; lessons: TeacherLesson[] },
  b: { name: string; libraryIds: string[]; lessons: TeacherLesson[] }
) =>
  a.name === b.name &&
  JSON.stringify([...a.libraryIds].sort()) === JSON.stringify([...b.libraryIds].sort()) &&
  JSON.stringify(a.lessons) === JSON.stringify(b.lessons);
