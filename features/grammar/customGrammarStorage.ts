import { grammarCategories as bundledGrammarCategories } from '../../content/lessons/grammarRegistry';
import { promotedGrammarLessons } from '../../content/lessons/promotedGrammar';
import { applyGrammarEdits } from '../lessons/builtInEdits';
import { emptyBuiltInEdits, type BuiltInEdits } from '../lessons/builtInEditsSchema';
import { getBuiltInEdits } from '../lessons/builtInEditsStorage';
import { getLiveContentSnapshot } from '../lessons/liveContentStorage';
import { flattenGrammarLessons } from '../packs/packLibrary';
import { mergeCustomGrammar, normalizeCustomGrammarLesson, toPlayableGrammarLesson, type CustomGrammarLesson } from './customGrammar';

// The raw grammar lessons of the live content (Studio's Original Ellie mode), as authored.
export const getCustomGrammarLessonRecords = async (
  options: { forceRefresh?: boolean } = {}
): Promise<CustomGrammarLesson[]> => {
  const snapshot = await getLiveContentSnapshot(options).catch(() => null);
  return (snapshot?.payload.customGrammarLessons ?? [])
    .map(normalizeCustomGrammarLesson)
    .filter((lesson): lesson is CustomGrammarLesson => !!lesson);
};

// The same lessons, prepared to be played like the built-in ones. A class pack never has any.
export const getCustomGrammarLessons = async (options: { forceRefresh?: boolean } = {}) =>
  (await getCustomGrammarLessonRecords(options)).map(toPlayableGrammarLesson);

// Grammar lessons written in Studio and then promoted into the app (npm run promote), prepared once.
const promotedGrammar = promotedGrammarLessons
  .map(normalizeCustomGrammarLesson)
  .filter((lesson): lesson is CustomGrammarLesson => !!lesson)
  .map(toPlayableGrammarLesson);

// Everything the Grammar screens list, before a class hides anything: the built-in lessons and the promoted
// ones, with the owner's edits (hidden, renamed...), plus the grammar lessons written in Studio and not yet
// promoted. A Studio lesson with the id of a promoted one takes its place.
export const buildGrammarCatalog = (customLessons: any[], edits: BuiltInEdits) => {
  const categories = mergeCustomGrammar(
    applyGrammarEdits(mergeCustomGrammar(bundledGrammarCategories, promotedGrammar), edits.grammar),
    customLessons
  );
  return { categories, lessons: flattenGrammarLessons(categories) };
};

export const getGrammarCatalog = async (options: { forceRefresh?: boolean } = {}) => {
  const [custom, edits] = await Promise.all([
    getCustomGrammarLessons(options).catch(() => []),
    getBuiltInEdits(options).catch(() => emptyBuiltInEdits()),
  ]);
  return { ...buildGrammarCatalog(custom, edits), edits };
};
