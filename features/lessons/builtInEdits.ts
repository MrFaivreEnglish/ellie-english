import type { ChapterAppLinkDefinition, ChapterCategory, ChapterLesson } from '../../content/lessons/lessonTypes';
import type { Word } from '../../types/VocabularyTypes';
import { withMix } from '../grammar/customGrammar';
import { toWordGroups } from '../vocabulary/wordGroups';
import { makeChapterEditId } from './builtInEditsSchema';
import type { ChapterEdit, GrammarEdit, VocabularyEdit } from './builtInEditsSchema';

export * from './builtInEditsSchema';
// ---- Chapters ---------------------------------------------------------------------------------

export const applyChapterEdits = (categories: ChapterCategory[], edits: Record<string, ChapterEdit>): ChapterCategory[] => {
  if (!Object.keys(edits).length) return categories;

  return categories
    .map((category) => ({
      ...category,
      lessons: category.lessons.flatMap((lesson): ChapterLesson[] => {
        // Chapters added in Studio are edited in Studio's own chapter list.
        if (lesson.isCustom) return [lesson];
        const edit = edits[makeChapterEditId(category.title, lesson.title)];
        if (!edit) return [lesson];
        if (edit.hidden) return [];

        const next: ChapterLesson = { ...lesson };
        if (edit.title) next.title = edit.title;
        if (edit.url) next.url = edit.url;
        if (edit.appLinks) {
          // Pronunciation links are not editable in Studio, so they stay.
          const kept = (lesson.appLinks ?? []).filter((link) => link.target === 'pronunciation');
          const linked: ChapterAppLinkDefinition[] = edit.appLinks.map((link) => ({
            label: link.lessonTitle || next.title,
            target: link.target,
            lessonTitle: link.lessonTitle,
            ...(link.lessonId ? { lessonId: link.lessonId } : {}),
          }));
          next.appLinks = [...linked, ...kept];
          delete next.liveAppLink;
        }
        return [next];
      }),
    }))
    .filter((category) => category.lessons.length > 0);
};

// ---- Vocabulary lessons -----------------------------------------------------------------------

// The new words, in titled groups when any word has a group. A group keeps the pictures (sheets) it had.
const wordsAsFlashcards = (original: any, words: Word[]) => {
  if (!words.some((word) => word.group)) return words.map(({ english, french }) => ({ english, french }));

  const before: any[] = Array.isArray(original?.flashcards) && Array.isArray(original.flashcards[0]?.words) ? original.flashcards : [];
  return toWordGroups(words).map((group) => {
    const old = before.find((candidate) => String(candidate?.category ?? '').trim().toLowerCase() === group.category.toLowerCase());
    return {
      ...group,
      ...(old?.imageUrl ? { imageUrl: old.imageUrl } : {}),
      ...(old?.image ? { image: old.image } : {}),
    };
  });
};

export const patchVocabularyLesson = (lesson: any, edit: VocabularyEdit) => {
  const next: any = { ...lesson };
  if (edit.title) {
    // Chapter links written before the rename still find the lesson by its old title.
    next.originalTitle = lesson.originalTitle ?? lesson.title;
    next.title = edit.title;
  }
  if (edit.description) next.description = edit.description;
  if (edit.imageUrl) next.imageUrl = edit.imageUrl;
  if (edit.thumbnailUrl) {
    next.thumbnailUrl = edit.thumbnailUrl;
    // A bundled picture would win over the hosted one.
    delete next.thumbnail;
  }
  if (edit.difficulty) next.difficulty = edit.difficulty;
  if (edit.flashcards?.length) next.flashcards = wordsAsFlashcards(lesson, edit.flashcards);
  return next;
};

export const applyVocabularyEditsToList = (lessons: any[], edits: Record<string, VocabularyEdit>): any[] => {
  if (!Object.keys(edits).length) return lessons;
  return lessons.flatMap((lesson) => {
    const edit = edits[String(lesson?.id ?? '')];
    if (!edit) return [lesson];
    return edit.hidden ? [] : [patchVocabularyLesson(lesson, edit)];
  });
};

export const applyVocabularyEdits = <T extends { lessons: any[] }>(categories: T[], edits: Record<string, VocabularyEdit>): T[] => {
  if (!Object.keys(edits).length) return categories;
  return categories
    .map((category) => ({ ...category, lessons: applyVocabularyEditsToList(category.lessons, edits) }))
    .filter((category) => category.lessons.length > 0);
};

// ---- Grammar lessons --------------------------------------------------------------------------

type GrammarLevel = { group: string; title: string; subcategories: Array<{ title: string; lessons: any[]; mixedLesson?: any }> };

export const applyGrammarEdits = <T extends GrammarLevel>(levels: T[], edits: Record<string, GrammarEdit>): T[] => {
  if (!Object.keys(edits).length) return levels;

  return levels
    .map((level) => ({
      ...level,
      subcategories: level.subcategories
        .map((sub) => {
          let touched = false;
          const lessons = sub.lessons.flatMap((lesson) => {
            const edit = edits[String(lesson?.id ?? '')];
            if (!edit) return [lesson];
            touched = true;
            if (edit.hidden) return [];
            return [
              {
                ...lesson,
                ...(edit.title ? { title: edit.title } : {}),
                ...(edit.description ? { description: edit.description } : {}),
                ...(edit.imageUrl ? { imageUrl: edit.imageUrl } : {}),
              },
            ];
          });
          return touched ? { ...sub, lessons, mixedLesson: withMix({ title: sub.title, lessons }).mixedLesson } : sub;
        })
        .filter((sub) => sub.lessons.length > 0),
    }))
    .filter((level) => level.subcategories.length > 0) as T[];
};

// Only the built-in lessons the owner edited (and kept), in their edited form. Chapter links use these to
// find a renamed lesson, which they may still call by its old title.
export const editedVocabularyLessons = (lessons: any[], edits: Record<string, VocabularyEdit>): any[] =>
  lessons.flatMap((lesson) => {
    const edit = edits[String(lesson?.id ?? '')];
    return edit && !edit.hidden ? [patchVocabularyLesson(lesson, edit)] : [];
  });
