const { toBundledVocabularyLesson, mergeBundledVocabulary } = require('../scripts/promoteLogic');

const live = (id: string, title: string, pairs: Array<[string, string]> = [['cat', 'chat']]) => ({
  id,
  title,
  description: ' about animals ',
  imageUrl: 'https://example.com/a.webp',
  thumbnailUrl: 'https://example.com/t.webp',
  category: 'Animals',
  flashcards: pairs.map(([english, french]) => ({ english, french })),
  isCustom: true,
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-07T00:00:00Z',
  creditName: 'Someone',
});

describe('toBundledVocabularyLesson', () => {
  it('keeps only what the bundled file holds', () => {
    expect(toBundledVocabularyLesson(live('pack-1', ' Pets '))).toEqual({
      id: 'pack-1',
      title: 'Pets',
      description: 'about animals',
      imageUrl: 'https://example.com/a.webp',
      thumbnailUrl: 'https://example.com/t.webp',
      category: 'Animals',
      flashcards: [{ english: 'cat', french: 'chat' }],
    });
  });

  it('drops incomplete word pairs and refuses a lesson with nothing left', () => {
    const lesson = live('pack-2', 'Half', [['dog', 'chien'], ['bird', '']]);
    expect(toBundledVocabularyLesson(lesson).flashcards).toEqual([{ english: 'dog', french: 'chien' }]);
    expect(toBundledVocabularyLesson(live('pack-3', 'Empty', [['x', '']]))).toBeNull();
    expect(toBundledVocabularyLesson(live('', 'No id'))).toBeNull();
    expect(toBundledVocabularyLesson(null)).toBeNull();
  });

  it('files a lesson with no category under Custom and omits an empty thumbnail', () => {
    const lesson = { ...live('pack-4', 'Plain'), category: '', thumbnailUrl: '' };
    const bundled = toBundledVocabularyLesson(lesson);
    expect(bundled.category).toBe('Custom');
    expect('thumbnailUrl' in bundled).toBe(false);
  });
});

describe('mergeBundledVocabulary', () => {
  const old = toBundledVocabularyLesson(live('pack-1', 'Pets'));

  it('adds new lessons first, in Studio order, and keeps the old ones', () => {
    const result = mergeBundledVocabulary([old], [live('pack-2', 'Farm'), live('pack-3', 'Zoo')]);
    expect(result.next.map((lesson: any) => lesson.id)).toEqual(['pack-2', 'pack-3', 'pack-1']);
    expect(result.added).toHaveLength(2);
  });

  it('replaces a lesson with the same id when it was corrected in Studio', () => {
    const result = mergeBundledVocabulary([old], [live('pack-1', 'Pets', [['cat', 'chat'], ['dog', 'chien']])]);
    expect(result.updated).toHaveLength(1);
    expect(result.next).toHaveLength(1);
    expect(result.next[0].flashcards).toHaveLength(2);
  });

  it('reports a lesson already in the app unchanged, and never removes one that is no longer live', () => {
    const result = mergeBundledVocabulary([old], [live('pack-1', 'Pets')]);
    expect(result.unchanged).toHaveLength(1);
    expect(result.added).toHaveLength(0);
    expect(mergeBundledVocabulary([old], []).next).toEqual([old]);
  });

  it('counts the lessons it had to skip', () => {
    expect(mergeBundledVocabulary([], [live('pack-5', 'Empty', [['x', '']])]).skipped).toBe(1);
  });
});
