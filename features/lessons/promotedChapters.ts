import { normalizeCustomChapter, type CustomChapter } from './customChapterStorage';

// Chapters written in Ellie Studio and then promoted into the app (`npm run promote`). They ship inside
// the app, so they are there from the first launch. A chapter published live with the same id takes
// their place (a correction).
const promoted = require('../../content/lessons/promotedChapters.json') as unknown[];

export const promotedChapters: CustomChapter[] = promoted
  .map(normalizeCustomChapter)
  .filter((chapter): chapter is CustomChapter => !!chapter);

export const combineChapters = (bundled: CustomChapter[], live: CustomChapter[]): CustomChapter[] => {
  const byId = new Map(bundled.map((chapter) => [chapter.id, chapter] as const));
  live.forEach((chapter) => byId.set(chapter.id, chapter));
  // Level by level, in the order the owner numbered them (unnumbered ones last).
  return [...byId.values()].sort((a, b) => {
    const level = a.categoryTitle.localeCompare(b.categoryTitle, undefined, { sensitivity: 'base' });
    if (level !== 0) return level;
    if (a.position !== b.position) {
      if (a.position === 0) return 1;
      if (b.position === 0) return -1;
      return a.position - b.position;
    }
    return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
  });
};
