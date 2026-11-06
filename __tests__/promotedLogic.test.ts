import { GRAMMAR_LEVELS } from '../content/lessons/grammarRegistry';
import { emptyGrammarForm, formToLesson } from '../features/grammar/grammarDraft';
import { normalizeCustomGrammarLesson } from '../features/grammar/customGrammar';
import { chapterIsEdited, moveVisible, splitGrammar, splitVocabulary, withoutAppCopies, withoutGrammarAppCopies } from '../features/packs/promotedLogic';
import type { TeacherLesson } from '../features/packs/teacherPackLogic';

const lesson = (id: string, title: string, words: Array<[string, string]> = [['cat', 'chat']], extra: Partial<TeacherLesson> = {}): TeacherLesson => ({
  id,
  title,
  category: 'Animals',
  description: '',
  imageUrl: '',
  thumbnailUrl: '',
  flashcards: words.map(([english, french]) => ({ english, french })),
  ...extra,
});

// What the app holds for a promoted lesson: the same words, in the app's own file format.
const promotedFile = (id: string, title: string, words: Array<[string, string]> = [['cat', 'chat']]) => ({
  id,
  title,
  description: '',
  imageUrl: '',
  category: 'Animals',
  flashcards: words.map(([english, french]) => ({ english, french })),
});

describe('promoted vocabulary lessons are standard', () => {
  const promoted = [promotedFile('p1', 'Pets')];

  it('separates the lessons the app now holds word for word from the ones that are still yours', () => {
    const { yours, inApp } = splitVocabulary([lesson('p1', 'Pets'), lesson('n1', 'New one')], promoted);
    expect(inApp.map((item) => item.id)).toEqual(['p1']);
    expect(yours.map((item) => item.id)).toEqual(['n1']);
  });

  it('keeps a lesson that was changed after it was promoted among yours, since it is newer than the app', () => {
    const changed = lesson('p1', 'Pets', [['cat', 'chat'], ['dog', 'chien']]);
    expect(splitVocabulary([changed], promoted)).toEqual({ yours: [changed], inApp: [] });
    expect(splitVocabulary([lesson('p1', 'Pets renamed')], promoted).yours).toHaveLength(1);
  });

  it('drops only identical copies when asked, so an adjustment or a hide can take effect', () => {
    const lessons = [lesson('p1', 'Pets'), lesson('n1', 'New one')];
    expect(withoutAppCopies(lessons, ['p1'], promoted).map((item) => item.id)).toEqual(['n1']);
    // not asked for: kept
    expect(withoutAppCopies(lessons, ['other'], promoted)).toHaveLength(2);
    // a copy that differs from the app is not ours to drop silently
    const changed = [lesson('p1', 'Pets', [['cat', 'chat'], ['dog', 'chien']])];
    expect(withoutAppCopies(changed, ['p1'], promoted)).toHaveLength(1);
  });
});

describe('promoted grammar lessons are standard', () => {
  const written = () => {
    const form = { ...emptyGrammarForm(GRAMMAR_LEVELS[0]), id: 'g1', title: 'Can', topic: 'Modals', trueFalse: [{ statement: 'She can swim.', isTrue: true }] };
    return normalizeCustomGrammarLesson(formToLesson(form).lesson)!;
  };

  it('finds the live copy that equals the app’s lesson, ignoring the dates', () => {
    const live = written();
    // The promoted file reads back to the same lesson, with its own dates.
    const promoted = [{ ...live, createdAt: '2020-01-01T00:00:00Z', updatedAt: '2020-01-02T00:00:00Z' }];
    expect(splitGrammar([live], promoted).inApp).toHaveLength(1);
    expect(splitGrammar([live], promoted).yours).toHaveLength(0);
  });

  it('keeps a lesson edited since it was promoted, and only drops identical copies', () => {
    const live = written();
    const promoted = [{ ...live }];
    const edited = { ...live, title: 'Can (new)' };
    expect(splitGrammar([edited], promoted)).toEqual({ yours: [edited], inApp: [] });
    expect(withoutGrammarAppCopies([live], ['g1'], promoted)).toEqual([]);
    expect(withoutGrammarAppCopies([edited], ['g1'], promoted)).toEqual([edited]);
  });
});

describe('moving a lesson among the lessons that are on show', () => {
  const items = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  const visible = (item: { id: string }) => item.id !== 'b';

  it('swaps with the next visible neighbour and leaves the hidden one in place', () => {
    expect(moveVisible(items, 'a', 1, visible).map((item) => item.id)).toEqual(['c', 'b', 'a', 'd']);
    expect(moveVisible(items, 'd', -1, visible).map((item) => item.id)).toEqual(['a', 'b', 'd', 'c']);
  });

  it('does nothing at the end of the list', () => {
    expect(moveVisible(items, 'a', -1, visible)).toBe(items);
    expect(moveVisible(items, 'd', 1, visible)).toBe(items);
    expect(moveVisible(items, 'missing', 1, visible)).toBe(items);
  });
});

describe('a chapter edit the app already contains is no edit', () => {
  const chapter = { title: 'Chapter 1 : Dear Diary...', url: 'https://digipad.app/p/1' };
  const links = [{ target: 'vocabulary', lessonTitle: 'Pets', lessonId: 'p1' }];

  it('is not edited once the new title and link are in the app', () => {
    expect(chapterIsEdited({ title: 'Chapter 1 : Dear Diary...', url: 'https://digipad.app/p/1' }, chapter, links)).toBe(false);
  });

  it('is edited while the title, the link or the lessons differ from the app', () => {
    expect(chapterIsEdited({ title: 'Another title' }, chapter, links)).toBe(true);
    expect(chapterIsEdited({ url: 'https://example.com' }, chapter, links)).toBe(true);
    expect(chapterIsEdited({ appLinks: [] }, chapter, links)).toBe(true);
    expect(chapterIsEdited({ appLinks: [{ target: 'vocabulary', lessonTitle: 'Renamed later', lessonId: 'p1' }] }, chapter, links)).toBe(false);
  });

  it('is not edited when there is no edit', () => {
    expect(chapterIsEdited(undefined, chapter, links)).toBe(false);
    expect(chapterIsEdited({}, chapter, links)).toBe(false);
  });
});

import { grammarIsEdited, vocabularyIsEdited } from '../features/packs/promotedLogic';

describe('a lesson edit the app already contains is no edit', () => {
  const standard = {
    id: '1',
    title: 'Pets',
    description: 'Animals',
    imageUrl: 'https://x/a.webp',
    thumbnailUrl: 'https://x/t.webp',
    difficulty: 2,
    flashcards: [{ words: [{ english: 'cat', french: 'chat' }], category: 'Home' }],
  };

  it('is not edited once the new values are in the app, words and groups included', () => {
    expect(
      vocabularyIsEdited({ title: 'Pets', description: 'Animals', difficulty: 2, flashcards: [{ english: 'cat', french: 'chat', group: 'Home' }] }, standard)
    ).toBe(false);
  });

  it('is edited while anything differs from the app', () => {
    expect(vocabularyIsEdited({ title: 'Pets 2' }, standard)).toBe(true);
    expect(vocabularyIsEdited({ difficulty: 3 }, standard)).toBe(true);
    expect(vocabularyIsEdited({ thumbnailUrl: 'https://x/other.webp' }, standard)).toBe(true);
    expect(vocabularyIsEdited({ flashcards: [{ english: 'cat', french: 'minou', group: 'Home' }] }, standard)).toBe(true);
    expect(vocabularyIsEdited({ flashcards: [{ english: 'cat', french: 'chat' }] }, standard)).toBe(true);
  });

  it('is not edited when there is no edit, or only a hide or a lock', () => {
    expect(vocabularyIsEdited(undefined, standard)).toBe(false);
    expect(vocabularyIsEdited({ hidden: true, ownerOnly: true }, standard)).toBe(false);
  });

  it('works the same way for grammar', () => {
    const lesson = { title: 'Can', description: 'Ability', imageUrl: 'https://x/c.webp' };
    expect(grammarIsEdited({ title: 'Can', description: 'Ability' }, lesson)).toBe(false);
    expect(grammarIsEdited({ title: 'Can (new)' }, lesson)).toBe(true);
    expect(grammarIsEdited({ imageUrl: 'https://x/d.webp' }, lesson)).toBe(true);
    expect(grammarIsEdited({ hidden: true }, lesson)).toBe(false);
  });
});
