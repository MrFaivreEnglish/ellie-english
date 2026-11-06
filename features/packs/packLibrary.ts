import { promotedVocabularyLessons } from '../../content/lessons/promotedVocabulary';

// A class pack picks bundled vocabulary lessons by id. null = no filter (default Ellie).
type WithId = { id?: string | number };

// Lessons that belong to the original Ellie only. The ones promoted from Studio are the owner's own work, so a
// teacher can neither pick them nor have them reach their class, whatever their pack says.
export const ownerOnlyLessonIds = (promoted: any[] = promotedVocabularyLessons): Set<string> => new Set(promoted.map((lesson) => String(lesson.id)));

const defaultOwnerOnly = ownerOnlyLessonIds();

export const filterLessonsByLibrary = <T extends WithId>(lessons: T[], libraryIds: string[] | null, ownerOnly: Set<string> = defaultOwnerOnly): T[] => {
  if (libraryIds === null) return lessons;
  const allowed = new Set(libraryIds);
  return lessons.filter((lesson) => allowed.has(String(lesson.id ?? '')) && !ownerOnly.has(String(lesson.id ?? '')));
};

// What a teacher can choose from: Ellie's vocabulary lessons without the ones kept for the original Ellie.
export const teacherLibraryCategories = <T extends { lessons: WithId[] }>(categories: T[], ownerOnly: Set<string> = defaultOwnerOnly): T[] =>
  categories
    .map((category) => ({ ...category, lessons: category.lessons.filter((lesson) => !ownerOnly.has(String(lesson.id ?? ''))) }))
    .filter((category) => category.lessons.length > 0);

type GrammarCategoryLike = { subcategories: Array<{ title: string; lessons: any[] }> };

// Hides the grammar topics a teacher switched off, and the single lessons they switched off inside the
// others. A topic left with no lesson, and a level left with no topic, disappear.
export const filterGrammarCategories = <T extends GrammarCategoryLike>(
  levels: T[],
  hiddenTopics: string[],
  hiddenLessons: string[] = []
): T[] => {
  if (hiddenTopics.length === 0 && hiddenLessons.length === 0) return levels;
  const topicsOff = new Set(hiddenTopics);
  const lessonsOff = new Set(hiddenLessons);
  return levels
    .map((level) => ({
      ...level,
      subcategories: level.subcategories
        .filter((sub) => !topicsOff.has(sub.title))
        .map((sub) => (lessonsOff.size ? { ...sub, lessons: sub.lessons.filter((lesson) => !lessonsOff.has(String(lesson?.id ?? ''))) } : sub))
        .filter((sub) => sub.lessons.length > 0),
    }))
    .filter((level) => level.subcategories.length > 0) as T[];
};

export const flattenGrammarLessons = (levels: GrammarCategoryLike[]): any[] =>
  levels.flatMap((level) => level.subcategories.flatMap((sub) => sub.lessons));

export const filterCategoriesByLibrary = <T extends { lessons: WithId[] }>(
  categories: T[],
  libraryIds: string[] | null,
  ownerOnly: Set<string> = defaultOwnerOnly
): T[] => {
  if (libraryIds === null) return categories;
  return categories
    .map((category) => ({ ...category, lessons: filterLessonsByLibrary(category.lessons, libraryIds, ownerOnly) }))
    .filter((category) => category.lessons.length > 0);
};
