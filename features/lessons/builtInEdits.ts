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

  // The built-in chapters of a level in the order the owner chose. They only swap places among themselves,
  // so a chapter added in Studio keeps its spot.
  const orderBuiltInChapters = (category: ChapterCategory): ChapterLesson[] => {
    const positionOf = (lesson: ChapterLesson) => edits[makeChapterEditId(category.title, lesson.title)]?.position;
    const builtIn = category.lessons.filter((lesson) => !lesson.isCustom);
    const sorted = sortByPosition(builtIn, positionOf);
    if (sorted === builtIn) return category.lessons;
    let next = 0;
    return category.lessons.map((lesson) => (lesson.isCustom ? lesson : sorted[next++]));
  };

  return categories
    .map((category) => ({
      ...category,
      lessons: orderBuiltInChapters(category).flatMap((lesson): ChapterLesson[] => {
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

// ---- Where each lesson is listed, and in what order --------------------------------------------

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Lessons with a position follow the order the owner chose. The others keep their order and come first,
// so a lesson that joins the category later is seen at the top.
export const sortByPosition = <T>(lessons: T[], positionOf: (lesson: T) => number | undefined): T[] => {
  const placed = lessons.filter((lesson) => positionOf(lesson));
  if (!placed.length) return lessons;
  const unplaced = lessons.filter((lesson) => !positionOf(lesson));
  return [...unplaced, ...placed.sort((a, b) => (positionOf(a) ?? 0) - (positionOf(b) ?? 0))];
};

const idOf = (lesson: any) => String(lesson?.id ?? '');

// The order of the categories themselves is kept with the lesson edits, under one entry per category
// (its place only), so the server needs nothing new.
export const categoryOrderKey = (title: string) => `category::${title.trim().toLowerCase()}`;
export const topicOrderKey = (level: string, topic: string) => `topic::${level.trim().toLowerCase()}::${topic.trim().toLowerCase()}`;

// A grammar topic the owner added before it has lessons: its entry carries the name as typed (`title`).
export const addedGrammarTopics = (edits: Record<string, GrammarEdit>, levels: readonly string[]) =>
  Object.entries(edits).flatMap(([key, edit]) => {
    if (!key.startsWith('topic::') || !edit.title) return [];
    const levelKey = key.slice('topic::'.length, key.indexOf('::', 'topic::'.length));
    const level = levels.find((item) => item.trim().toLowerCase() === levelKey);
    return level ? [{ key, level, topic: edit.title }] : [];
  });

export const orderVocabularyCategories =<T extends { title: string }>(categories: T[], edits: Record<string, VocabularyEdit>): T[] =>
  sortByPosition(categories, (category) => edits[categoryOrderKey(category.title)]?.position);

export const orderGrammarTopics = <T extends { group: string; subcategories: Array<{ title: string }> }>(levels: T[], edits: Record<string, GrammarEdit>): T[] =>
  levels.map((level) => {
    const subcategories = sortByPosition(level.subcategories, (sub) => edits[topicOrderKey(level.group, sub.title)]?.position);
    return subcategories === level.subcategories ? level : { ...level, subcategories };
  });

// Moves the lessons the owner put in another category (a new name makes a new category, at the end) and
// orders each category. Hidden lessons move too, so Studio lists them where they would be.
export const arrangeVocabularyCategories = <T extends { title: string; lessons: any[] }>(
  categories: T[],
  edits: Record<string, VocabularyEdit>
): T[] => {
  if (!Object.values(edits).some((edit) => edit.category || edit.position)) return categories;

  const moving = new Map<string, { title: string; lessons: any[] }>();
  const kept = categories.map((category) => ({
    ...category,
    lessons: category.lessons.filter((lesson) => {
      const to = edits[idOf(lesson)]?.category;
      if (!to || sameName(to, category.title)) return true;
      const key = to.trim().toLowerCase();
      const entry = moving.get(key) ?? { title: to.trim(), lessons: [] };
      entry.lessons.push(lesson);
      moving.set(key, entry);
      return false;
    }),
  }));

  const placed = kept.map((category) => {
    const arriving = moving.get(category.title.trim().toLowerCase());
    if (!arriving) return category;
    moving.delete(category.title.trim().toLowerCase());
    return { ...category, lessons: [...arriving.lessons, ...category.lessons] };
  });
  const added = [...moving.values()].map((entry) => ({ title: entry.title, lessons: entry.lessons }) as unknown as T);

  return [...placed, ...added]
    .map((category) => ({ ...category, lessons: sortByPosition(category.lessons, (lesson) => edits[idOf(lesson)]?.position) }))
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

export const applyVocabularyEdits = <T extends { title: string; lessons: any[] }>(categories: T[], edits: Record<string, VocabularyEdit>): T[] => {
  if (!Object.keys(edits).length) return categories;
  return arrangeVocabularyCategories(categories, edits)
    .map((category) => ({ ...category, lessons: applyVocabularyEditsToList(category.lessons, edits) }) as T)
    .filter((category) => category.lessons.length > 0);
};

// ---- Grammar lessons --------------------------------------------------------------------------

type GrammarLevel = { group: string; title: string; subcategories: Array<{ title: string; lessons: any[]; mixedLesson?: any }> };

// Moves the lessons the owner put under another level and topic (a new topic is added at the end of its
// level) and orders each topic. A topic whose lessons changed gets its mixed lesson made again.
export const arrangeGrammarLevels = <T extends GrammarLevel>(levels: T[], edits: Record<string, GrammarEdit>): T[] => {
  if (!Object.values(edits).some((edit) => (edit.level && edit.topic) || edit.position)) return levels;

  const moving: Array<{ lesson: any; level: string; topic: string; from: string }> = [];
  const next = levels.map((level) => ({
    ...level,
    subcategories: level.subcategories.map((sub) => ({
      ...sub,
      lessons: sub.lessons.filter((lesson) => {
        const edit = edits[idOf(lesson)];
        if (!edit?.level || !edit.topic) return true;
        if (sameName(edit.level, level.group) && sameName(edit.topic, sub.title)) return true;
        moving.push({ lesson, level: edit.level, topic: edit.topic, from: level.group });
        return false;
      }),
    })),
  }));

  // Last first, so lessons arriving in the same topic keep their order at its top.
  [...moving].reverse().forEach(({ lesson, level, topic, from }) => {
    // A level that no longer exists keeps the lesson in the level it came from.
    const target = next.find((item) => sameName(item.group, level)) ?? next.find((item) => item.group === from)!;
    let sub = target.subcategories.find((item) => sameName(item.title, topic));
    if (!sub) {
      sub = { title: topic.trim(), lessons: [] };
      target.subcategories.push(sub);
    }
    sub.lessons.unshift(lesson);
  });

  const before = new Map(levels.flatMap((level) => level.subcategories.map((sub) => [`${level.group}::${sub.title}`, sub.lessons.map(idOf).join('|')] as const)));
  return next
    .map((level) => ({
      ...level,
      subcategories: level.subcategories
        .map((sub) => {
          const lessons = sortByPosition(sub.lessons, (lesson) => edits[idOf(lesson)]?.position);
          if (before.get(`${level.group}::${sub.title}`) === lessons.map(idOf).join('|')) return sub;
          return { ...sub, lessons, mixedLesson: withMix({ title: sub.title, lessons }).mixedLesson };
        })
        .filter((sub) => sub.lessons.length > 0),
    }))
    .filter((level) => level.subcategories.length > 0) as T[];
};

export const applyGrammarEdits = <T extends GrammarLevel>(levels: T[], edits: Record<string, GrammarEdit>): T[] => {
  if (!Object.keys(edits).length) return levels;

  return arrangeGrammarLevels(levels, edits)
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
