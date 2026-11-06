const { splitBuiltInEdits } = require('../scripts/promoteLogic');

describe('lessons edited in Studio that are Ellie’s own', () => {
  const builtInIds = new Set(['21', 'BePreterit']);

  it('stay in Studio: promoting them would make a second lesson with the same id', () => {
    const published = [
      { id: 'gram-1', title: 'New in Studio' },
      { id: '21', title: 'Can, edited' },
      { id: 'BePreterit', title: 'Was / were, edited' },
      null,
    ];
    const { edited, rest } = splitBuiltInEdits(published, builtInIds);
    expect(edited.map((lesson: any) => lesson.id)).toEqual(['21', 'BePreterit']);
    expect(rest).toEqual([{ id: 'gram-1', title: 'New in Studio' }, null]);
  });

  it('are told apart by id alone, whatever type it was written with', () => {
    expect(splitBuiltInEdits([{ id: 21, title: 'Can' }], builtInIds).edited).toHaveLength(1);
    expect(splitBuiltInEdits([{ id: '22', title: 'Other' }], builtInIds).rest).toHaveLength(1);
  });
});
