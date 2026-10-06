// A class pack picks bundled vocabulary lessons by id. null = no filter (default Ellie).
type WithId = { id?: string | number };

export const filterLessonsByLibrary = <T extends WithId>(lessons: T[], libraryIds: string[] | null): T[] => {
  if (libraryIds === null) return lessons;
  const allowed = new Set(libraryIds);
  return lessons.filter((lesson) => allowed.has(String(lesson.id ?? '')));
};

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
  libraryIds: string[] | null
): T[] => {
  if (libraryIds === null) return categories;
  return categories
    .map((category) => ({ ...category, lessons: filterLessonsByLibrary(category.lessons, libraryIds) }))
    .filter((category) => category.lessons.length > 0);
};
