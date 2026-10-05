// A class pack picks bundled vocabulary lessons by id. null = no filter (default Ellie).
type WithId = { id?: string | number };

export const filterLessonsByLibrary = <T extends WithId>(lessons: T[], libraryIds: string[] | null): T[] => {
  if (libraryIds === null) return lessons;
  const allowed = new Set(libraryIds);
  return lessons.filter((lesson) => allowed.has(String(lesson.id ?? '')));
};

export const filterCategoriesByLibrary = <T extends { lessons: WithId[] }>(
  categories: T[],
  libraryIds: string[] | null
): T[] => {
  if (libraryIds === null) return categories;
  return categories
    .map((category) => ({ ...category, lessons: filterLessonsByLibrary(category.lessons, libraryIds) }))
    .filter((category) => category.lessons.length > 0);
};
