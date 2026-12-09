import type { Word } from '../../types/VocabularyTypes';

// Changes the owner makes in Ellie Studio to what is already in the app: fix a title or a word, swap a
// picture, re-link a chapter, or hide a lesson or chapter. They are stored with the live content and applied
// on top of the built-in content, so nothing in the code changes and "restore the original" is just
// deleting the edit. The same limits are applied by the class-packs function when the owner publishes.
export const EDIT_LIMITS = {
  entries: 600,
  id: 160,
  title: 120,
  description: 300,
  url: 500,
  appLinks: 12,
  words: 2000,
  group: 60,
  category: 60,
  position: 999,
} as const;

export type ChapterEditLink = { target: 'vocabulary' | 'grammar'; lessonTitle: string; lessonId?: string };

// A built-in chapter is found by its level and its original title: "6e::Chapter 1 : That's me!".
export type ChapterEdit = {
  hidden?: boolean;
  title?: string;
  url?: string;
  // The vocabulary and grammar lessons revised with the chapter. [] = none. Left out = as built.
  appLinks?: ChapterEditLink[];
  // Its place in its level (1 first), when the owner ordered the level.
  position?: number;
};

export type VocabularyEdit = {
  hidden?: boolean;
  // Erased by the owner: always hidden as well, and only listed under Studio's Erased filter.
  erased?: boolean;
  title?: string;
  description?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  difficulty?: number;
  // Replaces the words (with their group names). The pictures of a group are kept.
  flashcards?: Word[];
  // Kept for the original Ellie: teachers cannot choose this lesson and a class never shows it.
  ownerOnly?: boolean;
  // The category the lesson is listed under, when the owner moved it.
  category?: string;
  // Its place in its category (1 first), when the owner ordered the category.
  position?: number;
};

export type GrammarEdit = {
  hidden?: boolean;
  // Erased by the owner: always hidden as well, and only listed under Studio's Erased filter.
  erased?: boolean;
  // Kept for the original Ellie: a class never shows this lesson.
  ownerOnly?: boolean;
  title?: string;
  description?: string;
  imageUrl?: string;
  // The level and topic the lesson is listed under, when the owner moved it.
  level?: string;
  topic?: string;
  // Its place in its topic (1 first), when the owner ordered the topic.
  position?: number;
};

export type BuiltInEdits = {
  chapters: Record<string, ChapterEdit>;
  vocabulary: Record<string, VocabularyEdit>;
  grammar: Record<string, GrammarEdit>;
};

export const emptyBuiltInEdits = (): BuiltInEdits => ({ chapters: {}, vocabulary: {}, grammar: {} });

export const hasBuiltInEdits = (edits: BuiltInEdits) =>
  Object.keys(edits.chapters).length + Object.keys(edits.vocabulary).length + Object.keys(edits.grammar).length > 0;

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const httpsUrl = (value: unknown) => {
  const url = text(value, EDIT_LIMITS.url);
  return /^https:\/\/\S+$/i.test(url) ? url : '';
};
const webUrl = (value: unknown) => {
  const url = text(value, EDIT_LIMITS.url);
  return /^https?:\/\/\S+$/i.test(url) ? url : '';
};
const entriesOf = (raw: unknown): Array<[string, any]> =>
  raw && typeof raw === 'object' && !Array.isArray(raw)
    ? Object.entries(raw as Record<string, unknown>)
        .filter(([id]) => id.length > 0 && id.length <= EDIT_LIMITS.id)
        .slice(0, EDIT_LIMITS.entries)
    : [];

const parseLink = (raw: any): ChapterEditLink | null => {
  const target = raw?.target === 'vocabulary' || raw?.target === 'grammar' ? raw.target : null;
  const lessonTitle = text(raw?.lessonTitle, EDIT_LIMITS.title);
  const lessonId = text(raw?.lessonId, 64);
  if (!target || (!lessonTitle && !lessonId)) return null;
  return { target, lessonTitle, ...(lessonId ? { lessonId } : {}) };
};

export const parseChapterEdits = (raw: unknown): Record<string, ChapterEdit> => {
  const result: Record<string, ChapterEdit> = {};

  entriesOf(raw).forEach(([id, value]) => {
    const edit: ChapterEdit = {};
    if (value?.hidden === true) edit.hidden = true;
    const title = text(value?.title, EDIT_LIMITS.title);
    if (title) edit.title = title;
    const url = webUrl(value?.url);
    if (url) edit.url = url;
    if (Array.isArray(value?.appLinks)) {
      const seen = new Set<string>();
      edit.appLinks = value.appLinks
        .map(parseLink)
        .filter((link: ChapterEditLink | null): link is ChapterEditLink => {
          if (!link) return false;
          const key = `${link.target}:${link.lessonId ?? link.lessonTitle}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .slice(0, EDIT_LIMITS.appLinks);
    }
    const position = parsePosition(value?.position);
    if (position) edit.position = position;
    if (Object.keys(edit).length) result[id] = edit;
  });

  return result;
};

const parsePosition = (value: unknown) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= EDIT_LIMITS.position ? n : 0;
};

const parseWords = (raw: unknown): Word[] =>
  (Array.isArray(raw) ? raw : [])
    .slice(0, EDIT_LIMITS.words)
    .map((word: any) => {
      const group = text(word?.group, EDIT_LIMITS.group);
      return { english: text(word?.english, 200), french: text(word?.french, 200), ...(group ? { group } : {}) };
    })
    .filter((word) => word.english && word.french);

export const parseLessonEdits = (raw: any): Pick<BuiltInEdits, 'vocabulary' | 'grammar'> => {
  const vocabulary: Record<string, VocabularyEdit> = {};
  const grammar: Record<string, GrammarEdit> = {};

  entriesOf(raw?.vocabulary).forEach(([id, value]) => {
    const edit: VocabularyEdit = {};
    if (value?.hidden === true) edit.hidden = true;
    // Erased in Studio: students never see it (hidden too), and Studio stops listing it.
    if (value?.erased === true) {
      edit.erased = true;
      edit.hidden = true;
    }
    if (value?.ownerOnly === true) edit.ownerOnly = true;
    const title = text(value?.title, EDIT_LIMITS.title);
    if (title) edit.title = title;
    const description = text(value?.description, EDIT_LIMITS.description);
    if (description) edit.description = description;
    const imageUrl = httpsUrl(value?.imageUrl);
    if (imageUrl) edit.imageUrl = imageUrl;
    const thumbnailUrl = httpsUrl(value?.thumbnailUrl);
    if (thumbnailUrl) edit.thumbnailUrl = thumbnailUrl;
    if ([1, 2, 3].includes(Number(value?.difficulty))) edit.difficulty = Number(value.difficulty);
    const flashcards = parseWords(value?.flashcards);
    if (flashcards.length) edit.flashcards = flashcards;
    const category = text(value?.category, EDIT_LIMITS.category);
    if (category) edit.category = category;
    const position = parsePosition(value?.position);
    if (position) edit.position = position;
    if (Object.keys(edit).length) vocabulary[id] = edit;
  });

  entriesOf(raw?.grammar).forEach(([id, value]) => {
    const edit: GrammarEdit = {};
    if (value?.hidden === true) edit.hidden = true;
    // Erased in Studio: students never see it (hidden too), and Studio stops listing it.
    if (value?.erased === true) {
      edit.erased = true;
      edit.hidden = true;
    }
    if (value?.ownerOnly === true) edit.ownerOnly = true;
    const title = text(value?.title, EDIT_LIMITS.title);
    if (title) edit.title = title;
    const description = text(value?.description, EDIT_LIMITS.description);
    if (description) edit.description = description;
    const imageUrl = httpsUrl(value?.imageUrl);
    if (imageUrl) edit.imageUrl = imageUrl;
    const level = text(value?.level, EDIT_LIMITS.category);
    const topic = text(value?.topic, EDIT_LIMITS.category);
    if (level && topic) {
      edit.level = level;
      edit.topic = topic;
    }
    const position = parsePosition(value?.position);
    if (position) edit.position = position;
    if (Object.keys(edit).length) grammar[id] = edit;
  });

  return { vocabulary, grammar };
};

export const makeChapterEditId = (levelTitle: string, chapterTitle: string) => `${levelTitle.trim()}::${chapterTitle.trim()}`;

// A level (6e, 5e...) is renamed in the same list of edits, under its own name and no chapter: "6e::". Only its title counts,
// and only on the screens students read: the level keeps its real name everywhere else, so no other edit is lost.
export const makeLevelEditId = (levelTitle: string) => makeChapterEditId(levelTitle, '');
export const isLevelEditId = (id: string) => id.endsWith('::');
