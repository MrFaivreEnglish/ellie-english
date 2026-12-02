import { grammarCategories as bundledGrammarCategories } from '../../content/lessons/grammarRegistry';
import { promotedGrammarLessons } from '../../content/lessons/promotedGrammar';
import { applyGrammarEdits, orderGrammarTopics } from '../lessons/builtInEdits';
import { emptyBuiltInEdits, type BuiltInEdits } from '../lessons/builtInEditsSchema';
import { getBuiltInEdits } from '../lessons/builtInEditsStorage';
import { getActivePackCode, getLiveContentSnapshot } from '../lessons/liveContentStorage';
import { filterGrammarCategories, flattenGrammarLessons } from '../packs/packLibrary';
import { getOwnerOnlyLessons, noOwnerOnly } from '../packs/ownerOnlyStorage';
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
  // inApp: the update that carried the lesson flags it as new; its date here is only the day the app started.
  .map((lesson) => ({ ...toPlayableGrammarLesson(lesson), inApp: true }));

// Everything the Grammar screens list, before a class hides anything: the built-in lessons and the promoted
// ones, with the owner's edits (hidden, renamed...), plus the grammar lessons written in Studio and not yet
// promoted. A Studio lesson with the id of a promoted one takes its place.
// `includePromoted: false` is a teacher's class: the lessons promoted from Studio are the owner's own and stay out.
export const buildGrammarCatalog = (customLessons: any[], edits: BuiltInEdits, options: { includePromoted?: boolean } = {}) => {
  const categories = orderGrammarTopics(mergeCustomGrammar(
    applyGrammarEdits(mergeCustomGrammar(bundledGrammarCategories, options.includePromoted === false ? [] : promotedGrammar), edits.grammar),
    // A Studio lesson with the id of a lesson the owner hid stays hidden: it would otherwise come back as a new lesson.
    customLessons.filter((lesson) => !edits.grammar[String(lesson?.id ?? '')]?.hidden)
  ), edits.grammar);
  return { categories, lessons: flattenGrammarLessons(categories) };
};

export const getGrammarCatalog = async (options: { forceRefresh?: boolean } = {}) => {
  const [custom, edits] = await Promise.all([
    getCustomGrammarLessons(options).catch(() => []),
    getBuiltInEdits(options).catch(() => emptyBuiltInEdits()),
  ]);
  const inClass = !!(await getActivePackCode().catch(() => null));
  const built = buildGrammarCatalog(custom, edits, { includePromoted: !inClass });
  if (!inClass) return { ...built, edits };
  // A class never gets a grammar lesson the owner keeps for the original Ellie.
  const { grammar: keptBack } = await getOwnerOnlyLessons().catch(() => noOwnerOnly());
  const categories = filterGrammarCategories(built.categories, [], keptBack);
  return { categories, lessons: flattenGrammarLessons(categories), edits };
};
