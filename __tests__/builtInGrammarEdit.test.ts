import { grammarCategories } from '../content/lessons/grammarRegistry';
import { buildGrammarCatalog } from '../features/grammar/customGrammarStorage';
import { builtInLessonToForm } from '../features/grammar/builtInGrammarDraft';
import { formToLesson } from '../features/grammar/grammarDraft';
import { normalizeCustomGrammarLesson, toPlayableGrammarLesson } from '../features/grammar/customGrammar';
import { emptyBuiltInEdits } from '../features/lessons/builtInEditsSchema';

const level = grammarCategories[0];
const topic = level.subcategories.find((sub) => sub.lessons.filter((lesson: any) => lesson.practiceType !== 'vocabulary').length >= 2)!;
const original: any = topic.lessons.find((lesson: any) => lesson.practiceType !== 'vocabulary');

// What Studio saves when the owner edits one of Ellie's lessons.
const editedCopy = (title: string) => {
  const form = { ...builtInLessonToForm(original, { level: level.group, topic: topic.title }), title };
  return toPlayableGrammarLesson(normalizeCustomGrammarLesson(formToLesson(form).lesson)!);
};

const find = (catalog: ReturnType<typeof buildGrammarCatalog>) => catalog.lessons.filter((lesson: any) => String(lesson.id) === String(original.id));

describe('one of Ellie’s own grammar lessons, edited in Studio', () => {
  it('takes the place of the original, where it was, and only once', () => {
    const catalog = buildGrammarCatalog([editedCopy('My version')], emptyBuiltInEdits());
    expect(find(catalog).map((lesson: any) => lesson.title)).toEqual(['My version']);
    // The same topic without the edit (it also holds any lesson promoted from Studio): same lessons, same order.
    const idsIn = (source: ReturnType<typeof buildGrammarCatalog>) =>
      source.categories
        .find((entry) => entry.group === level.group)!
        .subcategories.find((entry) => entry.title === topic.title)!
        .lessons.map((lesson: any) => String(lesson.id));
    expect(idsIn(catalog)).toEqual(idsIn(buildGrammarCatalog([], emptyBuiltInEdits())));
  });

  it('is marked as a replacement, so it is not taken for a new lesson', () => {
    expect(find(buildGrammarCatalog([editedCopy('My version')], emptyBuiltInEdits()))[0]).toMatchObject({ isCustom: true, replacesLesson: true });
    expect(find(buildGrammarCatalog([], emptyBuiltInEdits()))[0]).not.toHaveProperty('replacesLesson');
  });

  it('stays hidden when the owner hides the lesson, instead of coming back as a new lesson', () => {
    const edits = { ...emptyBuiltInEdits(), grammar: { [String(original.id)]: { hidden: true } } };
    expect(find(buildGrammarCatalog([editedCopy('My version')], edits))).toEqual([]);
    expect(find(buildGrammarCatalog([], edits))).toEqual([]);
  });

  it('is a class’s too: a teacher’s class never gets Studio lessons, so it keeps the original', () => {
    expect(find(buildGrammarCatalog([], emptyBuiltInEdits(), { includePromoted: false }))[0].title).toBe(original.title);
  });
});
