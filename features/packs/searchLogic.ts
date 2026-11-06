import { lessonCategories } from '../../content/lessons/chapterData';
import { grammarCategories } from '../../content/lessons/grammarRegistry';
import { promotedVocabularyLessons } from '../../content/lessons/promotedVocabulary';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import type { PackDraft } from './teacherPackLogic';
import { promotedGrammarLessons } from '../../content/lessons/promotedGrammar';
import { splitGrammar, splitVocabulary } from './promotedLogic';
import { teacherLibraryCategories } from './packLibrary';

// One thing Studio's search can take you to: a lesson or a chapter, and the page and list that show it.
export type SearchSection = 'mine' | 'ownerGrammar' | 'chapters' | 'library';
export type SearchItem = {
  key: string;
  title: string;
  // Where it sits: a category, a level or a topic.
  hint: string;
  kind: 'vocabulary' | 'grammar' | 'chapter' | 'word';
  // Written in Studio, built into the app, or a library lesson a teacher can pick.
  origin: 'yours' | 'app' | 'library';
  section: SearchSection;
  // What to put in the page's filter when the result is opened (a word opens the lesson it is in).
  target?: string;
};

// What the owner can find: their own lessons and chapters, and everything built into the app.
// A teacher finds their own lessons and chapters, and the library lessons.
export const buildSearchItems = (draft: PackDraft, isOwner: boolean, keptBack?: Set<string>): SearchItem[] => {
  const items: SearchItem[] = [];

  // The owner's lessons that the app already holds are Ellie's: they come up under the app's own lessons.
  const ownLessons = isOwner ? splitVocabulary(draft.lessons, promotedVocabularyLessons).yours : draft.lessons;
  ownLessons.forEach((lesson) =>
    items.push({ key: `own-v-${lesson.id}`, title: lesson.title, hint: isOwner ? lesson.category : '', kind: 'vocabulary', origin: 'yours', section: 'mine' })
  );
  draft.chapters.forEach((chapter) =>
    items.push({ key: `own-c-${chapter.id}`, title: chapter.title, hint: chapter.categoryTitle, kind: 'chapter', origin: 'yours', section: 'chapters' })
  );

  if (isOwner) {
    splitGrammar(draft.grammarLessons ?? [], promotedGrammarLessons).yours.forEach((lesson) =>
      items.push({ key: `own-g-${lesson.id}`, title: lesson.title, hint: lesson.topic, kind: 'grammar', origin: 'yours', section: 'ownerGrammar' })
    );
    vocabularyCategories.forEach((category) =>
      category.lessons.forEach((lesson: any) =>
          items.push({ key: `app-v-${lesson.id}`, title: String(lesson.title), hint: category.title, kind: 'vocabulary', origin: 'app', section: 'mine' })
        )
    );
    grammarCategories.forEach((level) =>
      level.subcategories.forEach((sub) =>
        sub.lessons
          .filter((lesson: any) => lesson.id != null)
          .forEach((lesson: any) =>
            items.push({ key: `app-g-${lesson.id}`, title: String(lesson.title), hint: sub.title, kind: 'grammar', origin: 'app', section: 'ownerGrammar' })
          )
      )
    );
    lessonCategories.forEach((level) =>
      level.lessons
        .filter((chapter) => !chapter.isCustom)
        .forEach((chapter) =>
          items.push({ key: `app-c-${level.title}-${chapter.title}`, title: chapter.title, hint: level.title, kind: 'chapter', origin: 'app', section: 'chapters' })
        )
    );
  } else {
    teacherLibraryCategories(vocabularyCategories, keptBack).forEach((category) =>
      category.lessons.forEach((lesson: any) =>
        items.push({ key: `lib-v-${lesson.id}`, title: String(lesson.title), hint: category.title, kind: 'vocabulary', origin: 'library', section: 'library' })
      )
    );
  }

  return items;
};

const fold = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

type LessonLike = { title?: unknown; flashcards?: any[] };

// Every English and French word of a lesson, whether its cards are a flat list or titled groups.
const wordsOfLesson = (lesson: LessonLike): Array<{ english: string; french: string }> => {
  const cards = Array.isArray(lesson.flashcards) ? lesson.flashcards : [];
  return cards.flatMap((card: any) =>
    Array.isArray(card?.words)
      ? card.words.map((word: any) => ({ english: String(word?.english ?? ''), french: String(word?.french ?? '') }))
      : [{ english: String(card?.english ?? ''), french: String(card?.french ?? '') }]
  );
};

// Words (English or French) that contain the text, with the lesson each one is in. The owner searches their own
// lessons and everything built into the app; a teacher their own lessons and the library.
export const searchWords = (draft: PackDraft, isOwner: boolean, query: string, limit = 8, keptBack?: Set<string>): SearchItem[] => {
  const needle = fold(query.trim());
  if (needle.length < 2) return [];
  const found: SearchItem[] = [];

  const scan = (lesson: LessonLike, origin: SearchItem['origin'], section: SearchSection, idPart: string) => {
    const title = String(lesson.title ?? '');
    wordsOfLesson(lesson).forEach((word, index) => {
      if (found.length >= limit) return;
      if (fold(word.english).includes(needle) || fold(word.french).includes(needle)) {
        found.push({ key: `word-${idPart}-${index}`, title: `${word.english} · ${word.french}`, hint: title, kind: 'word', origin, section, target: title });
      }
    });
  };

  (isOwner ? splitVocabulary(draft.lessons, promotedVocabularyLessons).yours : draft.lessons).forEach((lesson) => scan(lesson, 'yours', 'mine', `own-${lesson.id}`));
  (isOwner ? vocabularyCategories : teacherLibraryCategories(vocabularyCategories, keptBack)).forEach((category) =>
    category.lessons.forEach((lesson: any) => {
      scan(lesson, isOwner ? 'app' : 'library', isOwner ? 'mine' : 'library', `lib-${lesson.id}`);
    })
  );
  return found;
};

// A list's own search box: does this text contain what was typed (accents and capitals ignored)?
export const matchesQuery = (text: string, query: string) => {
  const needle = fold(query.trim());
  return !needle || fold(text).includes(needle);
};

// Titles that start with what was typed come first, then titles that contain it, then the category or level.
export const searchItems = (items: SearchItem[], query: string, limit = 40): SearchItem[] => {
  const needle = fold(query.trim());
  if (needle.length < 2) return [];
  const rank = (item: SearchItem) => {
    const title = fold(item.title);
    if (title.startsWith(needle)) return 0;
    if (title.includes(needle)) return 1;
    return fold(item.hint).includes(needle) ? 2 : -1;
  };
  return items
    .map((item, index) => ({ item, index, rank: rank(item) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.item);
};
