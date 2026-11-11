import { lessonCategories } from '../content/lessons/chapterData';
import { applyChapterEdits, isLevelEditId, makeChapterEditId, makeLevelEditId, parseChapterEdits } from '../features/lessons/builtInEdits';

// The owner renames a level (6e, 5e...) for students. It is stored with the chapter edits, under "6e::".

describe('renaming a level', () => {
  const level = lessonCategories.find((entry) => entry.lessons.some((item) => !item.isCustom))!;
  const first = level.lessons.find((item) => !item.isCustom)!;

  it('is told apart from a chapter edit by having no chapter after the "::"', () => {
    expect(makeLevelEditId(' 6e ')).toBe('6e::');
    expect(isLevelEditId(makeLevelEditId('6e'))).toBe(true);
    expect(isLevelEditId(makeChapterEditId('6e', 'Chapter 1'))).toBe(false);
  });

  it('survives the same checks as any chapter edit, whether the app or the server reads it', () => {
    expect(parseChapterEdits({ '6e::': { title: '  Sixième  ' } })).toEqual({ '6e::': { title: 'Sixième' } });
    expect(parseChapterEdits({ '6e::': { title: '   ' } })).toEqual({});
  });

  it('changes nothing about the chapters: they are still found, renamed and hidden under the real level name', () => {
    const edits = parseChapterEdits({ [makeLevelEditId(level.title)]: { title: 'Sixième' }, [makeChapterEditId(level.title, first.title)]: { title: 'New title' } });
    const shown = applyChapterEdits(lessonCategories, edits).find((entry) => entry.title === level.title)!;
    expect(shown.lessons[0].title).toBe('New title');
    expect(shown.lessons).toHaveLength(level.lessons.length);
    // Only the level's own edit: nothing is lost or hidden.
    const onlyLevel = applyChapterEdits(lessonCategories, parseChapterEdits({ [makeLevelEditId(level.title)]: { title: 'Sixième' } }));
    expect(onlyLevel.find((entry) => entry.title === level.title)!.lessons).toHaveLength(level.lessons.length);
  });
});
