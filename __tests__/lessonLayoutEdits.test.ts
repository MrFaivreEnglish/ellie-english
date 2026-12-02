import { vocabularyCategories } from '../content/lessons/vocabularyRegistry';
import { grammarCategories } from '../content/lessons/grammarRegistry';
import {
  addedGrammarTopics,
  applyGrammarEdits,
  applyVocabularyEdits,
  arrangeGrammarLevels,
  arrangeVocabularyCategories,
  categoryOrderKey,
  orderGrammarTopics,
  orderVocabularyCategories,
  topicOrderKey,
  parseLessonEdits,
  sortByPosition,
} from '../features/lessons/builtInEdits';
import { layoutOf, setPositions } from '../features/packs/builtInEditHelpers';

const titlesIn = (categories: Array<{ title: string; lessons: any[] }>, title: string) =>
  categories.find((category) => category.title === title)?.lessons.map((lesson) => String(lesson.id)) ?? [];

const [first, second] = vocabularyCategories;
const lessonA = String(first.lessons[0].id);
const lessonB = String(first.lessons[1].id);

describe('moving a vocabulary lesson', () => {
  it('moves it to the top of another category', () => {
    const arranged = arrangeVocabularyCategories(vocabularyCategories, { [lessonA]: { category: second.title } });
    expect(titlesIn(arranged, first.title)).not.toContain(lessonA);
    expect(titlesIn(arranged, second.title)[0]).toBe(lessonA);
  });

  it('matches the category name whatever its case', () => {
    const arranged = arrangeVocabularyCategories(vocabularyCategories, { [lessonA]: { category: second.title.toUpperCase() } });
    expect(titlesIn(arranged, second.title)[0]).toBe(lessonA);
  });

  it('creates a new category at the end for a new name', () => {
    const arranged = arrangeVocabularyCategories(vocabularyCategories, { [lessonA]: { category: 'Brand new' } });
    expect(arranged[arranged.length - 1]).toMatchObject({ title: 'Brand new' });
    expect(titlesIn(arranged, 'Brand new')).toEqual([lessonA]);
  });

  it('drops a category the owner emptied', () => {
    const edits = Object.fromEntries(first.lessons.map((lesson: any) => [String(lesson.id), { category: second.title }]));
    const arranged = arrangeVocabularyCategories(vocabularyCategories, edits);
    expect(arranged.some((category) => category.title === first.title)).toBe(false);
  });

  it('applies with the other edits in the app, a hidden lesson staying hidden', () => {
    const shown = applyVocabularyEdits(vocabularyCategories, { [lessonA]: { category: second.title, hidden: true }, [lessonB]: { category: second.title } });
    expect(titlesIn(shown, second.title)).not.toContain(lessonA);
    expect(titlesIn(shown, second.title)[0]).toBe(lessonB);
  });
});

describe('ordering a category', () => {
  it('follows the places, with lessons that have none first', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    const places: Record<string, number> = { a: 3, b: 1, c: 2 };
    expect(sortByPosition(items, (item) => places[item.id]).map((item) => item.id)).toEqual(['d', 'b', 'c', 'a']);
  });

  it('orders a vocabulary category as the owner chose', () => {
    const ids = first.lessons.map((lesson: any) => String(lesson.id)).reverse();
    const edits = setPositions({}, ids);
    expect(titlesIn(arrangeVocabularyCategories(vocabularyCategories, edits), first.title)).toEqual(ids);
    expect(titlesIn(applyVocabularyEdits(vocabularyCategories, edits), first.title)).toEqual(ids);
  });

  it('keeps where a lesson is and its place when its content is restored', () => {
    expect(layoutOf({ title: 'x', category: 'Food', position: 2, hidden: true } as any)).toEqual({ category: 'Food', level: undefined, topic: undefined, position: 2 });
  });
});

describe('moving and ordering grammar lessons', () => {
  const level = grammarCategories[0];
  const [subA, subB] = level.subcategories;
  const grammarId = String(subA.lessons[0].id);
  const idsOf = (levels: typeof grammarCategories, group: string, topic: string) =>
    levels.find((item) => item.group === group)?.subcategories.find((sub) => sub.title === topic)?.lessons.map((lesson: any) => String(lesson.id)) ?? [];

  it('moves a lesson to another topic and makes the mixed practice again', () => {
    const arranged = arrangeGrammarLevels(grammarCategories, { [grammarId]: { level: level.group, topic: subB.title } });
    expect(idsOf(arranged, level.group, subB.title)[0]).toBe(grammarId);
    expect(idsOf(arranged, level.group, subA.title)).not.toContain(grammarId);
    const target = arranged[0].subcategories.find((sub) => sub.title === subB.title)!;
    expect(target.mixedLesson).not.toBe(subB.mixedLesson);
  });

  it('creates a new topic at the end of the level', () => {
    const arranged = arrangeGrammarLevels(grammarCategories, { [grammarId]: { level: level.group, topic: 'My topic' } });
    const subs = arranged[0].subcategories;
    expect(subs[subs.length - 1].title).toBe('My topic');
  });

  it('keeps a lesson in its level when the level it names does not exist', () => {
    const arranged = applyGrammarEdits(grammarCategories, { [grammarId]: { level: 'Nowhere', topic: subB.title } });
    expect(idsOf(arranged, level.group, subB.title)[0]).toBe(grammarId);
  });

  it('orders a topic as the owner chose, and leaves untouched topics as they were', () => {
    const ids = subA.lessons.map((lesson: any) => String(lesson.id)).reverse();
    const arranged = arrangeGrammarLevels(grammarCategories, setPositions({}, ids));
    expect(idsOf(arranged, level.group, subA.title)).toEqual(ids);
    expect(arranged[0].subcategories.find((sub) => sub.title === subB.title)?.mixedLesson).toBe(subB.mixedLesson);
  });
});

describe('reading moved and ordered lessons', () => {
  it('keeps a category, a level with its topic, and whole places from 1 to 999', () => {
    const parsed = parseLessonEdits({
      vocabulary: { a: { category: ' Food ', position: 2 }, b: { position: 0 }, c: { position: 1.5 } },
      grammar: { g: { level: 'L', topic: 'T', position: 999 }, h: { topic: 'alone' }, i: { position: 1000 } },
    });
    expect(parsed.vocabulary).toEqual({ a: { category: 'Food', position: 2 } });
    expect(parsed.grammar).toEqual({ g: { level: 'L', topic: 'T', position: 999 } });
  });
});

describe('ordering the categories themselves', () => {
  it('orders vocabulary categories, the ones without a place first', () => {
    const titles = vocabularyCategories.map((category) => category.title);
    const chosen = [titles[2], titles[0], titles[1]];
    const edits = setPositions({}, chosen.map(categoryOrderKey));
    const ordered = orderVocabularyCategories(vocabularyCategories, edits).map((category) => category.title);
    expect(ordered.slice(-3)).toEqual(chosen);
    expect(ordered).toHaveLength(titles.length);
  });

  it('matches a category whatever its case', () => {
    const edits = { [categoryOrderKey(first.title.toUpperCase())]: { position: 1 }, [categoryOrderKey(second.title)]: { position: 2 } };
    const ordered = orderVocabularyCategories([second, first], edits).map((category) => category.title);
    expect(ordered).toEqual([first.title, second.title]);
  });

  it('orders grammar topics within their level only', () => {
    const level = grammarCategories[0];
    const topics = level.subcategories.map((sub) => sub.title);
    const reversed = [...topics].reverse();
    const edits = setPositions({}, reversed.map((topic) => topicOrderKey(level.group, topic)));
    const ordered = orderGrammarTopics(grammarCategories, edits);
    expect(ordered[0].subcategories.map((sub) => sub.title)).toEqual(reversed);
    expect(ordered.slice(1)).toEqual(grammarCategories.slice(1));
  });

  it('keeps the place of a category through the server rules', () => {
    const key = categoryOrderKey('Food');
    expect(parseLessonEdits({ vocabulary: { [key]: { position: 3 } }, grammar: {} }).vocabulary).toEqual({ [key]: { position: 3 } });
  });
});

describe('grammar topics the owner adds', () => {
  const levels = grammarCategories.map((level) => level.group);

  it('reads an added topic back with its level and its name as typed', () => {
    const key = topicOrderKey(levels[1], 'Modal Verbs');
    expect(addedGrammarTopics({ [key]: { title: 'Modal Verbs' } }, levels)).toEqual([{ key, level: levels[1], topic: 'Modal Verbs' }]);
  });

  it('ignores lesson edits, places without a name, and levels that do not exist', () => {
    const edits = {
      '12': { title: 'A lesson' },
      [topicOrderKey(levels[0], 'x')]: { position: 2 },
      [topicOrderKey('Nowhere', 'y')]: { title: 'Y' },
    };
    expect(addedGrammarTopics(edits, levels)).toEqual([]);
  });

  it('survives the server rules', () => {
    const key = topicOrderKey(levels[0], 'Modal verbs');
    expect(parseLessonEdits({ vocabulary: {}, grammar: { [key]: { title: 'Modal verbs', position: 4 } } }).grammar).toEqual({
      [key]: { title: 'Modal verbs', position: 4 },
    });
  });
});
