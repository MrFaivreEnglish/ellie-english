import type { LearningLibrary } from '../progress/learningLibrary';

export type PlaySummary = {
  learntWordCount: number;
  dueWordCount: number;
  rushWordCount: number;
};

const toDayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// The same "due" rule as the My words page: a review word is due on or after its day.
export const getPlaySummary = (
  library: Pick<LearningLibrary, 'learnedWordCount' | 'reviewWords'>,
  rushWordCount: number,
  now: Date
): PlaySummary => {
  const todayKey = toDayKey(now);
  return {
    learntWordCount: library.learnedWordCount,
    dueWordCount: library.reviewWords.filter((word) => word.dueOn <= todayKey).length,
    rushWordCount,
  };
};
