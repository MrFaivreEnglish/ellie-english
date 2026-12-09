import { lessonCategories as chapterCategories } from '../content/lessons/chapterData';
import { vocabularyCategories } from '../content/lessons/vocabularyRegistry';
import { promotedVocabularyLessons } from '../content/lessons/promotedVocabulary';
import { grammarCategories } from '../content/lessons/grammarRegistry';
import { resolveChapterAppLink } from '../content/lessons/appLessonRegistry';
import {
  applyChapterEdits,
  applyGrammarEdits,
  applyVocabularyEdits,
  emptyBuiltInEdits,
  hasBuiltInEdits,
  makeChapterEditId,
  parseChapterEdits,
  parseLessonEdits,
  patchVocabularyLesson,
} from '../features/lessons/builtInEdits';
import { setErasedFor } from '../features/packs/builtInEditHelpers';

const level = chapterCategories[0];
const chapter = level.lessons.find((lesson) => !lesson.isCustom && (lesson.appLinks ?? []).some((link) => link.target === 'pronunciation'))!;
const chapterId = makeChapterEditId(level.title, chapter.title);

describe('reading edits', () => {
  it('keeps only what is usable and cleans every field', () => {
    const edits = parseChapterEdits({
      a: { title: ' New ', url: 'javascript:alert(1)', hidden: true, junk: 1 },
      b: { url: 'https://digipad.app/x' },
      c: { appLinks: [{ target: 'vocabulary', lessonTitle: 'Weather' }, { target: 'vocabulary', lessonTitle: 'Weather' }, { target: 'nonsense', lessonTitle: 'x' }, {}] },
      d: {},
      e: 'not an object',
    });
    expect(edits).toEqual({
      a: { hidden: true, title: 'New' },
      b: { url: 'https://digipad.app/x' },
      c: { appLinks: [{ target: 'vocabulary', lessonTitle: 'Weather' }] },
    });
  });

  it('ignores a rating outside 1 to 3, a picture that is not https, and a lesson with no words', () => {
    const { vocabulary, grammar } = parseLessonEdits({
      vocabulary: {
        '31': { difficulty: 7, imageUrl: 'http://x/y.png', thumbnailUrl: 'https://x/t.webp', flashcards: [{ english: 'a', french: '' }] },
        '32': { hidden: true },
      },
      grammar: { '1': { title: 'Present simple, fixed', imageUrl: 'https://x/g.webp', flashcards: [1] } },
    });
    expect(vocabulary).toEqual({ '31': { thumbnailUrl: 'https://x/t.webp' }, '32': { hidden: true } });
    expect(grammar).toEqual({ '1': { title: 'Present simple, fixed', imageUrl: 'https://x/g.webp' } });
  });

  it('an erased lesson is always hidden too, and bringing it back shows it again', () => {
    const { vocabulary, grammar } = parseLessonEdits({ vocabulary: { a: { erased: true } }, grammar: { b: { erased: true, hidden: false } } });
    expect(vocabulary.a).toEqual({ erased: true, hidden: true });
    expect(grammar.b).toEqual({ erased: true, hidden: true });
    const erased = setErasedFor({ a: { title: 'Kept' } } as Record<string, any>, ['a'], true);
    expect(erased.a).toEqual({ title: 'Kept', erased: true, hidden: true });
    expect(setErasedFor(erased, ['a'], false).a).toEqual({ title: 'Kept' });
    expect(setErasedFor({ a: { erased: true, hidden: true } } as Record<string, any>, ['a'], false)).toEqual({});
  });

  it('knows when there is nothing', () => {
    expect(hasBuiltInEdits(emptyBuiltInEdits())).toBe(false);
    expect(hasBuiltInEdits({ ...emptyBuiltInEdits(), grammar: { '1': { hidden: true } } })).toBe(true);
  });
});

describe('built-in chapters', () => {
  it('changes nothing when there are no edits', () => {
    expect(applyChapterEdits(chapterCategories, {})).toBe(chapterCategories);
  });

  it('hides a chapter, and its level when it was the last one', () => {
    const result = applyChapterEdits(chapterCategories, { [chapterId]: { hidden: true } });
    expect(result[0].lessons.some((lesson) => lesson.title === chapter.title)).toBe(false);
    expect(result[0].lessons).toHaveLength(level.lessons.length - 1);

    const onlyOne = [{ ...level, lessons: [chapter] }];
    expect(applyChapterEdits(onlyOne, { [chapterId]: { hidden: true } })).toEqual([]);
  });

  it('renames a chapter, changes its link and its lessons, and keeps the pronunciation links', () => {
    const result = applyChapterEdits(chapterCategories, {
      [chapterId]: { title: 'Chapter 0 (new)', url: 'https://digipad.app/new', appLinks: [{ target: 'vocabulary', lessonTitle: 'Weather', lessonId: '9' }] },
    });
    const edited = result[0].lessons.find((lesson) => lesson.title === 'Chapter 0 (new)')!;
    expect(edited.url).toBe('https://digipad.app/new');
    expect(edited.appLinks![0]).toMatchObject({ label: 'Weather', target: 'vocabulary', lessonTitle: 'Weather', lessonId: '9' });
    const pronunciation = (links: Array<{ target: string }> = []) => links.filter((link) => link.target === 'pronunciation').length;
    expect(pronunciation(edited.appLinks)).toBe(pronunciation(chapter.appLinks));
    expect(edited.appLinks!.filter((link) => link.target !== 'pronunciation')).toHaveLength(1);
    // The original object is untouched.
    expect(chapter.title).not.toBe('Chapter 0 (new)');
  });

  it('removes all the lessons of a chapter with an empty list, and leaves Studio-made chapters alone', () => {
    const custom = { id: 'chapter-1', title: chapter.title, url: 'https://x', isCustom: true as const };
    const result = applyChapterEdits([{ ...level, lessons: [chapter, custom] }], { [chapterId]: { appLinks: [] } });
    const edited = result[0].lessons[0];
    expect((edited.appLinks ?? []).every((link) => link.target === 'pronunciation')).toBe(true);
    expect(result[0].lessons[1]).toBe(custom);
  });

  it('puts the chapters of a level in the order the owner chose, around the chapters added in Studio', () => {
    const [a, b, c] = level.lessons.filter((lesson) => !lesson.isCustom);
    const custom = { id: 'chapter-1', title: 'Added', url: 'https://x', isCustom: true as const };
    const idOf = (lesson: { title: string }) => makeChapterEditId(level.title, lesson.title);
    const result = applyChapterEdits([{ ...level, lessons: [a, custom, b, c] }], {
      [idOf(c)]: { position: 1 },
      [idOf(a)]: { position: 2, title: 'Renamed' },
      [idOf(b)]: { position: 3 },
    });
    expect(result[0].lessons.map((lesson) => lesson.title)).toEqual([c.title, 'Added', 'Renamed', b.title]);
  });

  it('reads and keeps a chapter position', () => {
    expect(parseChapterEdits({ a: { position: 3 }, b: { position: 0 }, c: { position: 'x' } })).toEqual({ a: { position: 3 } });
  });
});

describe('built-in vocabulary lessons', () => {
  const grouped = vocabularyCategories
    .flatMap((category) => category.lessons)
    .find((lesson) => Array.isArray(lesson.flashcards?.[0]?.words) && lesson.flashcards.some((group: any) => group.imageUrl || group.image));
  // A built-in lesson, never one promoted from Studio (those sit first in the list and are edited elsewhere).
  const promotedIds = new Set(promotedVocabularyLessons.map((item: any) => String(item.id)));
  const lesson = vocabularyCategories.flatMap((category) => category.lessons).find((item: any) => !promotedIds.has(String(item.id)))!;
  const id = String(lesson.id);

  it('changes nothing when there are no edits', () => {
    expect(applyVocabularyEdits(vocabularyCategories, {})).toBe(vocabularyCategories);
  });

  it('hides a lesson', () => {
    const result = applyVocabularyEdits(vocabularyCategories, { [id]: { hidden: true } });
    expect(result.flatMap((category) => category.lessons).some((item) => String(item.id) === id)).toBe(false);
  });

  it('renames a lesson but remembers its old title, and a hosted card picture replaces the bundled one', () => {
    const patched = patchVocabularyLesson(lesson, { title: 'Renamed', thumbnailUrl: 'https://x/t.webp', difficulty: 3 });
    expect(patched.title).toBe('Renamed');
    expect(patched.originalTitle).toBe(lesson.title);
    expect(patched.thumbnailUrl).toBe('https://x/t.webp');
    expect('thumbnail' in patched).toBe(false);
    expect(patched.difficulty).toBe(3);
    expect(lesson.title).not.toBe('Renamed');
    // Twice keeps the very first title.
    expect(patchVocabularyLesson(patched, { title: 'Again' }).originalTitle).toBe(lesson.title);
  });

  it('a chapter written with the old title still finds the renamed lesson', () => {
    const patched = patchVocabularyLesson(lesson, { title: 'Renamed' });
    const link = resolveChapterAppLink({ label: 'x', target: 'vocabulary', lessonTitle: String(lesson.title) }, { vocabularyLessons: [patched] });
    expect(link?.lesson).toBe(patched);
  });

  it('fixing words keeps the pictures of the groups', () => {
    expect(grouped).toBeTruthy();
    const words = grouped!.flashcards.flatMap((group: any, index: number) =>
      group.words.map((word: any) => ({
        english: word.english,
        french: index === 0 ? 'corrigé' : word.french,
        group: group.category,
      }))
    );
    const patched = patchVocabularyLesson(grouped, { flashcards: words });
    expect(patched.flashcards).toHaveLength(grouped!.flashcards.length);
    patched.flashcards.forEach((group: any, index: number) => {
      const before = grouped!.flashcards[index];
      expect(group.category).toBe(before.category);
      expect(group.imageUrl).toBe(before.imageUrl);
      expect(group.image).toBe(before.image);
    });
    expect(patched.flashcards[0].words.every((word: any) => word.french === 'corrigé')).toBe(true);
  });

  it('a plain word list stays a plain list', () => {
    const patched = patchVocabularyLesson(lesson, { flashcards: [{ english: 'a', french: 'b' }] });
    expect(patched.flashcards).toEqual([{ english: 'a', french: 'b' }]);
  });
});

describe('built-in grammar lessons', () => {
  const topic = grammarCategories.flatMap((entry) => entry.subcategories).find((sub) => sub.lessons.length >= 3)!;
  const [first, second] = topic.lessons;

  it('changes nothing when there are no edits', () => {
    expect(applyGrammarEdits(grammarCategories, {})).toBe(grammarCategories);
  });

  it('hides a lesson and rebuilds the mixed practice without it', () => {
    const result = applyGrammarEdits(grammarCategories, { [String(first.id)]: { hidden: true } });
    const sub = result.flatMap((entry) => entry.subcategories).find((entry) => entry.title === topic.title)!;
    expect(sub.lessons.some((lesson: any) => lesson.id === first.id)).toBe(false);
    expect(sub.lessons).toHaveLength(topic.lessons.length - 1);
    if (sub.mixedLesson) expect(sub.mixedLesson.sourceLessonProgressKeys).not.toContain(String(first.id));
  });

  it('renames a lesson and swaps its picture without touching the original', () => {
    const result = applyGrammarEdits(grammarCategories, { [String(second.id)]: { title: 'Fixed title', imageUrl: 'https://x/g.webp' } });
    const sub = result.flatMap((entry) => entry.subcategories).find((entry) => entry.title === topic.title)!;
    const edited = sub.lessons.find((lesson: any) => lesson.id === second.id);
    expect(edited).toMatchObject({ title: 'Fixed title', imageUrl: 'https://x/g.webp' });
    expect(second.title).not.toBe('Fixed title');
  });
});
