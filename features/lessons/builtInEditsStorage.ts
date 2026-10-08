import { emptyBuiltInEdits, type BuiltInEdits } from './builtInEditsSchema';
import { getActivePackCode, getLiveContentSnapshot } from './liveContentStorage';

// The owner's edits to the built-in content, from the live content. A joined class has its own content
// and none of these, so it gets nothing.
export const getBuiltInEdits = async (options: { forceRefresh?: boolean } = {}): Promise<BuiltInEdits> => {
  if (await getActivePackCode()) return emptyBuiltInEdits();
  const snapshot = await getLiveContentSnapshot(options).catch(() => null);
  if (!snapshot) return emptyBuiltInEdits();
  return {
    chapters: snapshot.payload.chapterEdits,
    vocabulary: snapshot.payload.lessonEdits.vocabulary,
    grammar: snapshot.payload.lessonEdits.grammar,
  };
};
