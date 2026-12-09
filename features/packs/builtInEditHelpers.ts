// Small helpers for the edits the owner makes to what is built into Ellie (hide, rename, fix...), shared by the
// Vocabulary, Grammar and Chapters pages.

// The record without an edit that has nothing left in it ("hidden: undefined" is no change at all).
export const withoutEmpty = <T extends Record<string, unknown>>(record: T, id: string, edit: object | null): T => {
  const next: Record<string, any> = { ...record };
  const kept = edit ? Object.fromEntries(Object.entries(edit).filter(([, value]) => value !== undefined)) : {};
  if (Object.keys(kept).length) next[id] = kept;
  else delete next[id];
  return next as T;
};

// Hides or shows a set of built-in items in one change.
export const setHiddenFor = <T extends Record<string, any>>(record: T, ids: string[], hidden: boolean): T =>
  ids.reduce((next, id) => withoutEmpty(next, id, { ...(next[id] ?? {}), hidden: hidden ? true : undefined }), record);

// A built-in vocabulary lesson's words as the editor shows them: the groups of a grouped lesson become # groups.
export const builtInWordsOf = (lesson: any): Array<{ english: string; french: string; group?: string }> => {
  const cards: any[] = Array.isArray(lesson?.flashcards) ? lesson.flashcards : [];
  return cards.flatMap((card) =>
    Array.isArray(card?.words)
      ? card.words.map((word: any) => ({ english: String(word.english), french: String(word.french), group: String(card.category ?? '') }))
      : [{ english: String(card?.english ?? ''), french: String(card?.french ?? '') }]
  );
};

// Erases a set of built-in lessons (hidden from students and gone from Studio's lists) or brings them back, shown again.
export const setErasedFor = <T extends Record<string, any>>(record: T, ids: string[], erased: boolean): T =>
  ids.reduce(
    (next, id) => withoutEmpty(next, id, { ...(next[id] ?? {}), erased: erased ? true : undefined, hidden: erased ? true : undefined }),
    record
  );

// Keeps or releases a set of built-in lessons for the original Ellie in one change.
export const setOwnerOnlyFor = <T extends Record<string, any>>(record: T, ids: string[], ownerOnly: boolean): T =>
  ids.reduce((next, id) => withoutEmpty(next, id, { ...(next[id] ?? {}), ownerOnly: ownerOnly ? true : undefined }), record);

// Has the owner changed anything about this item besides hiding it, or keeping it for the original Ellie?
export const isEdited = (edit: { hidden?: boolean; ownerOnly?: boolean; erased?: boolean } | undefined): boolean =>
  !!edit && Object.entries(edit).some(([key, value]) => key !== 'hidden' && key !== 'ownerOnly' && key !== 'erased' && value !== undefined);

// Where a lesson is listed and its place there: kept when its content is restored to the original.
export const layoutOf = (edit: { category?: string; level?: string; topic?: string; position?: number } | undefined) =>
  edit ? { category: edit.category, level: edit.level, topic: edit.topic, position: edit.position } : null;

// The order of a category, first to last: each lesson gets its place.
export const setPositions = <T extends Record<string, any>>(record: T, ids: string[]): T =>
  ids.reduce((next, id, index) => withoutEmpty(next, id, { ...(next[id] ?? {}), position: index + 1 }), record);
