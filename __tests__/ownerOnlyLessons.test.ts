// A grammar lesson promoted from Studio, as the app's file holds it.
jest.mock('../content/lessons/promotedGrammar', () => {
  const { GRAMMAR_LEVELS } = require('../content/lessons/grammarRegistry');
  const { emptyGrammarForm, formToLesson } = require('../features/grammar/grammarDraft');
  const form = { ...emptyGrammarForm(GRAMMAR_LEVELS[0]), id: 'promoted-g1', title: 'Promoted rule', topic: 'Promoted topic', trueFalse: [{ statement: 'She can swim.', isTrue: true }] };
  return { promotedGrammarLessons: [formToLesson(form).lesson] };
});

import { emptyBuiltInEdits } from '../features/lessons/builtInEditsSchema';
import { buildGrammarCatalog } from '../features/grammar/customGrammarStorage';
import { filterCategoriesByLibrary, filterLessonsByLibrary, ownerOnlyLessonIds, teacherLibraryCategories } from '../features/packs/packLibrary';

const ids = (lessons: Array<{ id?: string | number }>) => lessons.map((lesson) => String(lesson.id));

describe('lessons kept for the original Ellie', () => {
  const categories = [
    { title: 'Food', lessons: [{ id: 'a' }, { id: 'p1' }] },
    { title: 'Only promoted', lessons: [{ id: 'p2' }] },
  ];
  const ownerOnly = ownerOnlyLessonIds([{ id: 'p1' }, { id: 'p2' }]);

  it('are left out of what a teacher can choose from, and a category left empty goes too', () => {
    const library = teacherLibraryCategories(categories, ownerOnly);
    expect(library.map((category) => category.title)).toEqual(['Food']);
    expect(ids(library[0].lessons)).toEqual(['a']);
  });

  it('never reach a class, even when an old pack still lists them', () => {
    expect(ids(filterLessonsByLibrary(categories[0].lessons, ['a', 'p1'], ownerOnly))).toEqual(['a']);
    expect(filterCategoriesByLibrary(categories, ['a', 'p1', 'p2'], ownerOnly).map((category) => category.title)).toEqual(['Food']);
  });

  it('are not touched for the original Ellie, which has no library filter', () => {
    expect(filterLessonsByLibrary(categories[0].lessons, null, ownerOnly)).toBe(categories[0].lessons);
    expect(filterCategoriesByLibrary(categories, null, ownerOnly)).toBe(categories);
  });
});

describe('grammar lessons promoted from Studio', () => {
  const titles = (catalog: ReturnType<typeof buildGrammarCatalog>) => catalog.lessons.map((lesson: any) => String(lesson.title));

  it('are part of the original Ellie’s grammar list', () => {
    expect(titles(buildGrammarCatalog([], emptyBuiltInEdits()))).toContain('Promoted rule');
  });

  it('stay out of a teacher’s class', () => {
    expect(titles(buildGrammarCatalog([], emptyBuiltInEdits(), { includePromoted: false }))).not.toContain('Promoted rule');
  });

  it('leave the rest of the list the same either way', () => {
    const withPromoted = titles(buildGrammarCatalog([], emptyBuiltInEdits())).filter((title) => title !== 'Promoted rule');
    expect(titles(buildGrammarCatalog([], emptyBuiltInEdits(), { includePromoted: false }))).toEqual(withPromoted);
  });
});
