// A class pack picks bundled vocabulary lessons by id. null = no filter (default Ellie).
type WithId = { id?: string | number };

export const filterLessonsByLibrary = <T extends WithId>(lessons: T[], libraryIds: string[] | null): T[] => {
  if (libraryIds === null) return lessons;
  const allowed = new Set(libraryIds);
  return lessons.filter((lesson) => allowed.has(String(lesson.id ?? '')));
};

type GrammarCategoryLike = { subcategories: Array<{ title: string; lessons: any[] }> };

// Hides the grammar subcategories a teacher switched off; a level left empty disappears.
export const filterGrammarCategories = <T extends GrammarCategoryLike>(levels: T[], hiddenTopics: string[]): T[] => {
  if (hiddenTopics.length === 0) return levels;
  const hidden = new Set(hiddenTopics);
  return levels
    .map((level) => ({ ...level, subcategories: level.subcategories.filter((sub) => !hidden.has(sub.title)) }))
    .filter((level) => level.subcategories.length > 0);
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
