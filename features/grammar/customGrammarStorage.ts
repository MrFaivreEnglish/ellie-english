import { getLiveContentSnapshot } from '../lessons/liveContentStorage';
import { normalizeCustomGrammarLesson, toPlayableGrammarLesson, type CustomGrammarLesson } from './customGrammar';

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
