import { normalizeCustomGrammarLesson, type CustomGrammarLesson } from '../grammar/customGrammar';
import type { GrammarEdit, VocabularyEdit } from '../lessons/builtInEditsSchema';
import { builtInWordsOf } from './builtInEditHelpers';
import { lessonAppStatus, type TeacherLesson } from './teacherPackLogic';

// Once a lesson is promoted (npm run promote) it is part of the app, so Studio treats it like any other lesson of
// Ellie: it is listed under "Ellie's lessons", where it can be adjusted or hidden. The copy Studio still holds
// (the live copy) is only kept for students on an older version of the app.
//
// The app lets a live copy win over the built-in one with the same id, and applies hides and adjustments to the
// built-in one only. So as soon as the owner adjusts or hides a promoted lesson, its live copy has to go, or nothing
// would change for students.

// ---- vocabulary

// Lessons written in Studio that the app now holds word for word ("in the app"), and the others: new ones, and ones
// changed since they were promoted.
export const splitVocabulary = (lessons: TeacherLesson[], promoted: any[]) => {
  const yours: TeacherLesson[] = [];
  const inApp: TeacherLesson[] = [];
  lessons.forEach((lesson) => (lessonAppStatus(lesson, promoted) === 'inApp' ? inApp : yours).push(lesson));
  return { yours, inApp };
};

// The lessons without the live copies of these promoted lessons (only copies that are identical to the app's).
export const withoutAppCopies = (lessons: TeacherLesson[], ids: string[], promoted: any[]): TeacherLesson[] =>
  lessons.filter((lesson) => !(ids.includes(lesson.id) && lessonAppStatus(lesson, promoted) === 'inApp'));

// ---- grammar

const stable = (value: unknown): string =>
  JSON.stringify(value, (_key, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : item
  );

// Everything that makes a grammar lesson what it is: not the dates, which differ between a copy and the app's file.
const grammarSignature = (lesson: CustomGrammarLesson) => stable({ ...lesson, createdAt: '', updatedAt: '', isCustom: true });

// The promoted lessons, read the way the app reads them.
const normalizedPromoted = (promoted: any[]): CustomGrammarLesson[] =>
  promoted.map(normalizeCustomGrammarLesson).filter((lesson): lesson is CustomGrammarLesson => !!lesson);

const sameAsPromoted = (lesson: CustomGrammarLesson, promoted: CustomGrammarLesson[]) => {
  const bundled = promoted.find((item) => item.id === lesson.id);
  return !!bundled && grammarSignature(bundled) === grammarSignature(lesson);
};

export const splitGrammar = (lessons: CustomGrammarLesson[], promoted: any[]) => {
  const bundled = normalizedPromoted(promoted);
  const yours: CustomGrammarLesson[] = [];
  const inApp: CustomGrammarLesson[] = [];
  lessons.forEach((lesson) => (sameAsPromoted(lesson, bundled) ? inApp : yours).push(lesson));
  return { yours, inApp };
};

export const withoutGrammarAppCopies = (lessons: CustomGrammarLesson[], ids: string[], promoted: any[]): CustomGrammarLesson[] => {
  const bundled = normalizedPromoted(promoted);
  return lessons.filter((lesson) => !(ids.includes(lesson.id) && sameAsPromoted(lesson, bundled)));
};

// ---- lists

// Moves an item one place up or down among the items that are on show, leaving the hidden ones where they are.
export const moveVisible = <T extends { id: string }>(items: T[], id: string, delta: -1 | 1, isVisible: (item: T) => boolean): T[] => {
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return items;
  let target = index + delta;
  while (target >= 0 && target < items.length && !isVisible(items[target])) target += delta;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

// ---- chapters

type ChapterEditLike = { title?: string; url?: string; appLinks?: Array<{ target: string; lessonTitle: string; lessonId?: string }> };

const linkKey = (link: { target: string; lessonTitle: string; lessonId?: string }) => `${link.target}:${link.lessonId ?? link.lessonTitle}`;

// An edit that says what the app already says is no edit: after a chapter's new title or link was promoted into the
// app, the edit that made it is still stored, but the chapter is back to standard.
export const chapterIsEdited = (
  edit: ChapterEditLike | undefined,
  chapter: { title: string; url: string },
  chapterLinks: Array<{ target: string; lessonTitle: string; lessonId?: string }>
): boolean => {
  if (!edit) return false;
  if (edit.title !== undefined && edit.title !== chapter.title) return true;
  if (edit.url !== undefined && edit.url !== chapter.url) return true;
  if (edit.appLinks !== undefined && JSON.stringify(edit.appLinks.map(linkKey)) !== JSON.stringify(chapterLinks.map(linkKey))) return true;
  return false;
};

// ---- lessons: an edit that says what the app already says is no edit

const wordsKey = (words: Array<{ english?: unknown; french?: unknown; group?: unknown }>) =>
  JSON.stringify(words.map((word) => [String(word.english ?? '').trim(), String(word.french ?? '').trim(), String(word.group ?? '').trim()]));

// After an adjustment was promoted, the edit that made it is still stored but the lesson is back to standard.
export const vocabularyIsEdited = (edit: VocabularyEdit | undefined, lesson: any): boolean => {
  if (!edit) return false;
  if (edit.title !== undefined && edit.title !== String(lesson.title)) return true;
  if (edit.description !== undefined && edit.description !== String(lesson.description ?? '')) return true;
  if (edit.imageUrl !== undefined && edit.imageUrl !== String(lesson.imageUrl ?? '')) return true;
  if (edit.thumbnailUrl !== undefined && edit.thumbnailUrl !== String(lesson.thumbnailUrl ?? '')) return true;
  if (edit.difficulty !== undefined && edit.difficulty !== (Number(lesson.difficulty) || 0)) return true;
  if (edit.flashcards !== undefined && wordsKey(edit.flashcards) !== wordsKey(builtInWordsOf(lesson))) return true;
  return false;
};

export const grammarIsEdited = (edit: GrammarEdit | undefined, lesson: any): boolean => {
  if (!edit) return false;
  if (edit.title !== undefined && edit.title !== String(lesson.title)) return true;
  if (edit.description !== undefined && edit.description !== String(lesson.description ?? '')) return true;
  if (edit.imageUrl !== undefined && edit.imageUrl !== String(lesson.imageUrl ?? '')) return true;
  return false;
};
