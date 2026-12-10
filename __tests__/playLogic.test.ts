import { getPlaySummary } from '../features/play/playLogic';

const review = (dueOn: string) => ({ english: 'cat', french: 'chat', dueOn }) as any;

describe('getPlaySummary', () => {
  it('counts review words due today or earlier', () => {
    const summary = getPlaySummary(
      { learnedWordCount: 40, reviewWords: [review('2026-12-09'), review('2026-12-10'), review('2026-12-11')] },
      25,
      new Date(2026, 11, 10, 18, 0)
    );

    expect(summary).toEqual({ learntWordCount: 40, dueWordCount: 2, rushWordCount: 25 });
  });

  it('reports nothing due for a new student', () => {
    expect(getPlaySummary({ learnedWordCount: 0, reviewWords: [] }, 0, new Date(2026, 11, 10))).toEqual({
      learntWordCount: 0,
      dueWordCount: 0,
      rushWordCount: 0,
    });
  });
});
